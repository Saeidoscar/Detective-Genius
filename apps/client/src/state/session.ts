import { create } from 'zustand'
import type { ConnectionState, MatchView } from '../transport/types'
import type { HostChatEvent, HostEvent, HostView } from '../transport/hostApi'
import { isChatEvent } from '../transport/hostApi'
import i18n, { setLanguage, type Language } from '../i18n'
import { initialScreen } from './onboarding'

/**
 * Which screen is showing.
 *
 * `table` is the read-only view used with V1's relay host; the host-driven
 * screens (`questions`, `answering`, `investigation`, `finished`) are what a V2
 * host's phases map to.
 */
export type Screen =
  | 'onboarding'
  | 'home'
  | 'profile'
  | 'settings'
  | 'local'
  | 'lobby' | 'questions' | 'answering' | 'investigation' | 'table' | 'finished'

/**
 * Whose hand the phone is in, for a pass-the-phone game.
 *
 * `awaitingHandover` is the cover: while it is true the game board is not on
 * screen at all, so nobody sees the previous detective's questions, answers or
 * evidence. This is UI state, not a rule — the host decides who *may* act.
 */
export interface LocalTurn {
  readonly playerId: string
  readonly nickname: string
  readonly awaitingHandover: boolean
}

interface SessionState {
  readonly language: Language
  readonly screen: Screen
  readonly nickname: string
  readonly roomCode: string | null
  readonly match: MatchView | null
  /** The host's projection, when the connection speaks `/api/v2/*`. */
  readonly host: HostView | null
  /** Chat delivered by the host, newest last. Private and public in one list. */
  readonly chat: readonly HostChatEvent[]
  /** The last refusal from the host, already translated to a key or sentence. */
  readonly actionError: string | null
  readonly connectionError: string | null
  /** Link health as reported by the transport, never inferred here. */
  readonly connection: ConnectionState
  /** Set while a pass-the-phone case is open; null for any other game. */
  readonly local: LocalTurn | null

  setLanguageChoice: (language: Language) => void
  goToLobby: (roomCode: string, nickname: string) => void
  goHome: () => void
  /** Hub navigation (bottom bar). Never used to leave a live match. */
  goTo: (screen: 'home' | 'profile' | 'settings') => void
  setMatch: (match: MatchView) => void
  setHost: (host: HostView) => void
  pushEvents: (events: readonly HostEvent[]) => void
  pushChat: (message: HostChatEvent) => void
  setActionError: (message: string | null) => void
  setConnectionError: (message: string | null) => void
  setConnection: (connection: ConnectionState) => void
  /** Opens the setup screen for a game on this one device. */
  startLocal: () => void
  setLocalTurn: (turn: LocalTurn | null) => void
}

/** Host phase -> screen. A phase this build does not know keeps the current one. */
export function screenForPhase(phase: HostView['phase']): Screen {
  switch (phase) {
    case 'LOBBY':
      return 'lobby'
    case 'QUESTION_CREATION':
      return 'questions'
    case 'ANSWERING':
      return 'answering'
    case 'DISTRIBUTION':
    case 'INVESTIGATION':
      return 'investigation'
    case 'FINISHED':
      return 'finished'
  }
}

const MAX_CHAT = 200

/**
 * UI session state only: which screen is showing and what the host said.
 * No game rules live here, and none may be added — see src/test/no-rules.test.ts.
 */
export const useSession = create<SessionState>()((set) => ({
  // Seeded from i18next so the two cannot start out disagreeing.
  language: i18n.language === 'en' ? 'en' : 'fa',
  screen: initialScreen(),
  nickname: '',
  roomCode: null,
  match: null,
  host: null,
  chat: [],
  actionError: null,
  connectionError: null,
  connection: 'connected',
  local: null,

  setLanguageChoice: (language) => {
    set({ language })
    void setLanguage(language)
  },
  goToLobby: (roomCode, nickname) => set({ screen: 'lobby', roomCode, nickname }),
  goTo: (screen) => set({ screen }),
  startLocal: () =>
    set({
      screen: 'local',
      roomCode: null,
      match: null,
      host: null,
      chat: [],
      actionError: null,
      connectionError: null,
      connection: 'connected',
    }),
  setLocalTurn: (local) => set({ local }),
  goHome: () =>
    set({
      screen: 'home',
      roomCode: null,
      match: null,
      host: null,
      chat: [],
      actionError: null,
      connectionError: null,
      connection: 'connected',
      local: null,
    }),
  setMatch: (match) =>
    set({
      match,
      roomCode: match.roomCode,
      screen: match.phase === 'lobby' ? 'lobby' : 'table',
    }),
  setHost: (host) =>
    set({
      host,
      match: null,
      roomCode: host.roomPin,
      screen: screenForPhase(host.phase),
      // A refusal belongs to the action that caused it; a new state clears it.
      actionError: null,
    }),
  pushEvents: (events) =>
    set((state) => {
      const chats = events.filter(isChatEvent)
      if (chats.length === 0) return {}
      const chat = [...state.chat, ...chats].slice(-MAX_CHAT)
      return { chat }
    }),
  pushChat: (message) => set((state) => ({ chat: [...state.chat, message].slice(-MAX_CHAT) })),
  setActionError: (actionError) => set({ actionError }),
  setConnectionError: (connectionError) => set({ connectionError }),
  setConnection: (connection) => set({ connection }),
}))

export function currentLanguage(): Language {
  return useSession.getState().language
}
