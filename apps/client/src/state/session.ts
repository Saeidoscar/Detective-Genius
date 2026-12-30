import { create } from 'zustand'
import type { ConnectionState, MatchView } from '../transport/types'
import type { HostChatEvent, HostChatMessage, HostEvent, HostView } from '../transport/hostApi'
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
  /** After the rules, before the hub: language, then the hand evidence is written in. */
  | 'setup'
  | 'home'
  | 'profile'
  | 'settings'
  | 'local'
  /** The dossier's three sub-screens: customization, question archive, record. */
  | 'studio' | 'archive' | 'history'
  | 'lobby' | 'questions' | 'answering' | 'investigation' | 'table' | 'finished'
  /** The online door: sign in, open or join a room. Before a match, so not a host screen. */
  | 'online'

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
  /** Chat this player may read, newest last. Private and public in one list. */
  readonly chat: readonly HostChatEvent[]
  /**
   * Letters already folded away, keyed by `<room pin>:<player id>`.
   *
   * The Joker's commission is a document, not a toast: it must stay readable,
   * but it must not sit on top of the board every time the phone changes hands.
   */
  readonly readLetters: readonly string[]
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
  /** Hub navigation (bottom bar and the dossier's own links). */
  goTo: (screen: 'home' | 'profile' | 'settings' | 'studio' | 'archive' | 'history') => void
  /** Opens the online door. Nothing is joined yet: the screen signs in and asks for a room. */
  goOnline: () => void
  setMatch: (match: MatchView) => void
  setHost: (host: HostView) => void
  pushEvents: (events: readonly HostEvent[]) => void
  pushChat: (message: HostChatEvent) => void
  /** Replaces the chat with the lines the host says this player may read. */
  setChat: (messages: readonly HostChatMessage[]) => void
  /** Folds a document away, or opens it again. */
  setLetterFolded: (key: string, folded: boolean) => void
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
  readLetters: [],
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
  goOnline: () =>
    set({
      screen: 'online',
      roomCode: null,
      match: null,
      host: null,
      chat: [],
      readLetters: [],
      actionError: null,
      connectionError: null,
      connection: 'connected',
    }),
  startLocal: () =>
    set({
      screen: 'local',
      roomCode: null,
      match: null,
      host: null,
      chat: [],
      readLetters: [],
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
      readLetters: [],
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
      const error = events.find(e => e.type === 'error')
      if (error && typeof error.message === 'string') return { actionError: error.message }
      if (chats.length === 0) return {}
      const chat = [...state.chat, ...chats].slice(-MAX_CHAT)
      return { chat }
    }),
  pushChat: (message) => set((state) => ({ chat: [...state.chat, message].slice(-MAX_CHAT) })),
  setChat: (messages) =>
    set({
      // The host is the authority on the audience, so this replaces rather than
      // merges: a line the host no longer offers is a line this player may not read.
      chat: messages.map((message) => ({ ...message, type: 'chat' as const })).slice(-MAX_CHAT),
    }),
  setLetterFolded: (key, folded) =>
    set((state) =>
      folded
        ? state.readLetters.includes(key)
          ? {}
          : { readLetters: [...state.readLetters, key] }
        : { readLetters: state.readLetters.filter((entry) => entry !== key) },
    ),
  setActionError: (actionError) => set({ actionError }),
  setConnectionError: (connectionError) => set({ connectionError }),
  setConnection: (connection) => set({ connection }),
}))

export function currentLanguage(): Language {
  return useSession.getState().language
}
