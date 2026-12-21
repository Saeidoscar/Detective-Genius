import { create } from 'zustand'
import type { ConnectionState, MatchView } from '../transport/types'
import i18n, { setLanguage, type Language } from '../i18n'

export type Screen = 'home' | 'lobby' | 'table'

interface SessionState {
  readonly language: Language
  readonly screen: Screen
  readonly nickname: string
  readonly roomCode: string | null
  readonly match: MatchView | null
  readonly connectionError: string | null
  /** Link health as reported by the transport, never inferred here. */
  readonly connection: ConnectionState

  setLanguageChoice: (language: Language) => void
  goToLobby: (roomCode: string, nickname: string) => void
  goHome: () => void
  setMatch: (match: MatchView) => void
  setConnectionError: (message: string | null) => void
  setConnection: (connection: ConnectionState) => void
}

/**
 * UI session state only: which screen is showing and what the host said.
 * No game rules live here, and none may be added — see src/test/no-rules.test.ts.
 */
export const useSession = create<SessionState>()((set) => ({
  // Seeded from i18next so the two cannot start out disagreeing.
  language: i18n.language === 'en' ? 'en' : 'fa',
  screen: 'home',
  nickname: '',
  roomCode: null,
  match: null,
  connectionError: null,
  connection: 'connected',

  setLanguageChoice: (language) => {
    set({ language })
    void setLanguage(language)
  },
  goToLobby: (roomCode, nickname) => set({ screen: 'lobby', roomCode, nickname }),
  goHome: () =>
    set({ screen: 'home', roomCode: null, match: null, connectionError: null, connection: 'connected' }),
  setMatch: (match) =>
    set({
      match,
      roomCode: match.roomCode,
      screen: match.phase === 'lobby' ? 'lobby' : 'table',
    }),
  setConnectionError: (connectionError) => set({ connectionError }),
  setConnection: (connection) => set({ connection }),
}))

export function currentLanguage(): Language {
  return useSession.getState().language
}
