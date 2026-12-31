import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it } from 'vitest'
import i18n, { setLanguage } from '../i18n'
import { leaveActiveHost, setActiveHostLink } from '../state/activeHost'
import { useSession } from '../state/session'
import {
  parseHostView,
  type HostChatEvent,
  type HostChatMessage,
  type HostIntent,
  type HostLink,
  type HostView,
} from '../transport/hostApi'
import { OnlineTransport, type OnlineCredentials, type SocketLike } from '../transport/onlineApi'
import { ChatPanel } from '../ui/components/ChatPanel'
import { InvestigationScreen } from '../ui/screens/InvestigationScreen'

/**
 * Sent letters, their audience, and the handwriting on a paper — the regression
 * tests for #191's four parts that nothing else covered.
 *
 * What the other files already prove, and this one does not repeat:
 *   * `online-api.test.ts` — the transport turns a `LETTER` frame into one event
 *     for the intended seat and drops the rest;
 *   * `game-screens.test.tsx` — the panel sends `{type:'chat', to}` and prints
 *     "To Watson" once;
 *   * `exchange.test.ts` / `exchange-ui.test.tsx` — offer/accept/withdraw, the
 *     stale-offer refusal, consent copy and the receipt.
 *
 * What is only here: a recipient that stays legible *after* the filter changes,
 * a fourth seat that sees neither letter, one server echo producing one line, a
 * socket reconnect that duplicates nothing, history cleared on leaving a case,
 * both hands on an original / shared copy / public dossier, and an invalid style
 * that attaches no identity.
 *
 * Every name, case and line below is synthetic. No real chat, account id or
 * private view appears in this file.
 */

interface SentIntent {
  readonly type: string
  readonly [key: string]: unknown
}

/** The host link the panel talks to. `serverEcho` is the online transport's flag. */
class FakeLink implements HostLink {
  readonly playerId = 'p1'
  readonly intents: SentIntent[] = []
  readonly serverEcho: boolean

  constructor(serverEcho = false) {
    this.serverEcho = serverEcho
  }

  async connect(): Promise<void> {}

  subscribe(): () => void {
    return () => {}
  }

  subscribeStatus(): () => void {
    return () => {}
  }

  subscribeHost(): () => void {
    return () => {}
  }

  async sendIntent(intent: HostIntent): Promise<HostView | null> {
    this.intents.push(JSON.parse(JSON.stringify(intent)) as SentIntent)
    return null
  }

  close(): void {}
}

const PLAYERS = [
  { id: 'p1', nickname: 'Ada', avatarId: 'detective', isReady: true },
  { id: 'p2', nickname: 'Watson', avatarId: 'doctor', isReady: true },
  { id: 'p3', nickname: 'Moriarty', avatarId: 'joker', isReady: true },
  { id: 'p4', nickname: 'Nadia', avatarId: 'owl', isReady: true },
]

/** A projection in the shape the host sends, with four synthetic seats. */
const view = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  playerId: 'p1',
  phase: 'INVESTIGATION',
  roomPin: 'DG-0042',
  hostPlayerId: 'p1',
  players: PLAYERS.map((player) => ({ ...player, solvedChallengesCount: 0, mistakes: 0 })),
  roundState: {
    currentRound: 'ROUND_1',
    originalPlayerCount: 4,
    durationMinutes: 15,
    startedAtEpochMillis: Date.now(),
    deadlineEpochMillis: Date.now() + 60_000,
    isResolved: false,
  },
  assignedQuestionsToAnswer: [],
  receivedPackages: [],
  publiclyRevealedPackages: [],
  solvedChallenges: [],
  mistakes: 0,
  remainingMistakes: 2,
  bonusMistakeAllowance: 0,
  hasCorrectlyIdentifiedJoker: false,
  isEliminated: false,
  eliminationReason: null,
  winnerPlayerId: null,
  gameWinnerType: 'NONE',
  gameEndReason: null,
  publishedWills: [],
  pendingWill: null,
  isJoker: false,
  ...overrides,
})

let now = 1_700_000_000_000

/** One letter, as the host delivers it to this seat. */
const letter = (overrides: Partial<HostChatMessage> = {}): HostChatEvent => ({
  type: 'chat',
  id: `m-${now++}`,
  senderId: 'p1',
  senderNickname: 'Ada',
  recipientId: 'p2',
  text: 'Meet me by the clock',
  timestamp: now,
  ...overrides,
})

/** Installs the projection and returns the parsed host. */
async function installLink(overrides: Record<string, unknown> = {}, serverEcho = false) {
  const link = new FakeLink(serverEcho)
  setActiveHostLink(link)
  const parsed = parseHostView(view(overrides))
  expect(parsed).not.toBeNull()
  await act(async () => {
    useSession.getState().setHost(parsed as HostView)
  })
  return { link, host: parsed as HostView }
}

function renderPanel(initial: 'public' | 'private' = 'private') {
  return render(
    <I18nextProvider i18n={i18n}>
      <ChatPanel initial={initial} />
    </I18nextProvider>,
  )
}

const letters = () =>
  Array.from(screen.getByTestId('chat-messages').querySelectorAll('li.dg-missive')) as HTMLElement[]
const bodies = () => letters().map((item) => item.textContent ?? '')

beforeEach(async () => {
  await act(async () => {
    await setLanguage('en')
  })
  leaveActiveHost()
  useSession.setState({ host: null, actionError: null, chat: [], readLetters: [] })
  localStorage.clear()
  sessionStorage.clear()
})

describe('a letter says who it is for, and stays saying it', () => {
  it('names each recipient before and after the filter changes', async () => {
    const user = userEvent.setup()
    await installLink()
    await act(async () => {
      useSession.setState({
        chat: [
          letter({ id: 'to-b', recipientId: 'p2', text: 'Meet me by the clock' }),
          letter({ id: 'to-c', recipientId: 'p3', text: 'Burn the ledger' }),
        ],
      })
    })
    renderPanel()

    expect(letters()).toHaveLength(2)
    expect(bodies()[0]).toContain('To')
    expect(bodies()[0]).toContain('Watson')
    expect(bodies()[0]).toContain('Meet me by the clock')
    expect(bodies()[1]).toContain('Moriarty')
    expect(bodies()[1]).toContain('Burn the ledger')

    // The filter is the recipient drawer. Narrowing to Moriarty must not hide who
    // the remaining line is addressed to — that is the regression #191 fixed.
    await user.click(screen.getByRole('button', { name: /send a letter to/i }))
    await user.click(screen.getByRole('option', { name: 'Moriarty' }))

    expect(letters()).toHaveLength(1)
    expect(bodies()[0]).toContain('To')
    expect(bodies()[0]).toContain('Moriarty')
    expect(bodies()[0]).toContain('Burn the ledger')
    expect(bodies().join(' ')).not.toContain('Meet me by the clock')

    // Back to Watson: the other line returns with its own recipient intact.
    await user.click(screen.getByRole('button', { name: /send a letter to/i }))
    await user.click(screen.getByRole('option', { name: 'Watson' }))
    expect(letters()).toHaveLength(1)
    expect(bodies()[0]).toContain('Watson')
    expect(bodies()[0]).toContain('Meet me by the clock')
  })

  it('keeps the recipient legible in Persian, with a mixed-script name', async () => {
    await act(async () => {
      await setLanguage('fa')
    })
    await installLink({
      playerId: 'p1',
      players: [
        { id: 'p1', nickname: 'آدا', avatarId: 'detective', isReady: true },
        { id: 'p2', nickname: 'Sara رضایی', avatarId: 'doctor', isReady: true },
        { id: 'p3', nickname: 'موریارتی', avatarId: 'joker', isReady: true },
        { id: 'p4', nickname: 'نادیا', avatarId: 'owl', isReady: true },
      ],
    })
    await act(async () => {
      useSession.setState({
        chat: [
          letter({ id: 'fa-out', recipientId: 'p2', text: 'پرونده را ببین' }),
          letter({
            id: 'fa-in',
            senderId: 'p3',
            senderNickname: 'موریارتی',
            recipientId: 'p1',
            text: 'ساعت را دیدی؟',
          }),
        ],
      })
    })
    renderPanel()

    const [outgoing, incoming] = bodies()
    expect(outgoing).toContain('به')
    expect(outgoing).toContain('Sara رضایی')
    expect(incoming).toContain('نامه‌ای از')
    expect(incoming).toContain('موریارتی')

    // The mixed-script name is isolated in a bdi, and the line itself carries
    // dir="auto" so the letter's own text decides its direction.
    expect(letters()[0]!.querySelector('bdi')?.textContent).toBe('Sara رضایی')
    expect(letters()[0]!.querySelector('p')?.getAttribute('dir')).toBe('auto')
  })

  it('shows the permitted sender to the receiving seat, and nothing to a fourth seat', async () => {
    const delivered = [
      letter({ id: 'for-b', senderId: 'p1', senderNickname: 'Ada', recipientId: 'p2', text: 'only for Watson' }),
      letter({ id: 'for-c', senderId: 'p1', senderNickname: 'Ada', recipientId: 'p3', text: 'only for Moriarty' }),
      letter({ id: 'for-d', senderId: 'p3', senderNickname: 'Moriarty', recipientId: 'p4', text: 'only for Nadia' }),
    ]

    // The seat the first line is addressed to sees its sender and no other line.
    await installLink({ playerId: 'p2' })
    await act(async () => {
      useSession.setState({ chat: delivered })
    })
    const first = renderPanel()
    expect(bodies()).toHaveLength(1)
    expect(bodies()[0]).toContain('A letter from')
    expect(bodies()[0]).toContain('Ada')
    expect(bodies()[0]).toContain('only for Watson')
    expect(bodies().join(' ')).not.toContain('only for Moriarty')
    expect(bodies().join(' ')).not.toContain('only for Nadia')
    first.unmount()

    // A seat named in none of them sees none of them, even when every line is
    // already in this client's chat state: the panel filters by audience itself,
    // so a leaked line still cannot be read.
    await installLink({ playerId: 'p4' })
    await act(async () => {
      useSession.setState({ chat: delivered })
    })
    renderPanel()
    expect(letters()).toHaveLength(1) // only the line addressed to Nadia
    expect(bodies()[0]).toContain('Moriarty')
    expect(bodies().join(' ')).not.toContain('only for Watson')

    await act(async () => {
      useSession.setState({ chat: [delivered[0]!, delivered[1]!] })
    })
    expect(screen.getByTestId('chat-messages').textContent).toContain('No letters yet')
  })

  it('turns one server echo into exactly one visible line', async () => {
    const user = userEvent.setup()
    // The online transport echoes the sender's own line; the on-device table does
    // not. Sending must therefore not add a line locally here, or the echo doubles it.
    const { link } = await installLink({}, true)
    renderPanel()

    await user.click(screen.getByRole('button', { name: /send a letter to/i }))
    await user.click(screen.getByRole('option', { name: 'Watson' }))
    await user.type(screen.getByPlaceholderText(/write a message/i), 'Meet me by the clock')
    await user.click(screen.getByRole('button', { name: /^send$/i }))

    expect(link.intents).toEqual([{ type: 'chat', text: 'Meet me by the clock', to: 'p2' }])
    expect(letters()).toHaveLength(0)
    expect(screen.getByTestId('chat-messages').textContent).toContain('No letters yet')

    // The server's echo, once.
    await act(async () => {
      useSession.getState().pushEvents([
        letter({ id: 'echo-1', recipientId: 'p2', text: 'Meet me by the clock' }),
      ])
    })

    expect(letters()).toHaveLength(1)
    expect(bodies()[0]).toContain('To')
    expect(bodies()[0]).toContain('Watson')
    // The printed body is the letter, not the label that names its recipient.
    expect(letters()[0]!.querySelector('p.dg-missive__text')?.textContent).toBe('Meet me by the clock')
  })
})

describe('a dropped socket reconnects without duplicating a letter', () => {
  /** A socket the test drives by hand, as `online-api.test.ts` does. */
  class FakeSocket implements SocketLike {
    readonly sent: string[] = []
    onopen: ((event: unknown) => void) | null = null
    onmessage: ((event: { data: unknown }) => void) | null = null
    onclose: ((event: unknown) => void) | null = null
    onerror: ((event: unknown) => void) | null = null
    closed = false
    send(data: string): void {
      this.sent.push(data)
    }
    close(): void {
      this.closed = true
    }
    receive(frame: unknown): void {
      this.onmessage?.({ data: JSON.stringify(frame) })
    }
    frames(): Array<Record<string, unknown>> {
      return this.sent.map((line) => JSON.parse(line) as Record<string, unknown>)
    }
  }

  /** A scheduler whose timers fire only when the test says so. */
  function fakeScheduler() {
    const pending: Array<{ handler: () => void; ms: number; cancelled: boolean }> = []
    return {
      scheduler: {
        setTimeout: (handler: () => void, ms: number) => {
          const entry = { handler, ms, cancelled: false }
          pending.push(entry)
          return entry
        },
        clearTimeout: (handle: unknown) => {
          const entry = handle as { cancelled: boolean } | null
          if (entry !== null) entry.cancelled = true
        },
      },
      pending,
      runNext(): number {
        const entry = [...pending].reverse().find((candidate) => !candidate.cancelled)
        if (!entry) throw new Error('no pending timer')
        entry.cancelled = true
        entry.handler()
        return entry.ms
      },
    }
  }

  const credentials = (overrides: Partial<OnlineCredentials> = {}): OnlineCredentials => ({
    accountId: 'account-1',
    nickname: 'Ada',
    accessToken: 'dga_token',
    refreshToken: 'dgr_token',
    accessExpiresAt: Date.now() + 10 * 60_000,
    ...overrides,
  })

  function build() {
    const sockets: FakeSocket[] = []
    const clock = fakeScheduler()
    const transport = new OnlineTransport({
      baseUrl: 'http://localhost:8080',
      code: 'DG-0042',
      credentials: credentials(),
      fetchImpl: (async () => new Response('{}', { status: 200 })) as unknown as typeof fetch,
      socketFactory: () => {
        const socket = new FakeSocket()
        sockets.push(socket)
        return socket
      },
      scheduler: clock.scheduler,
      reconnectBaseMs: 10,
    })
    return { transport, sockets, clock }
  }

  it('keeps the recipient, the body and the line count across a reconnect', async () => {
    const { transport, sockets, clock } = build()
    // The panel reads the seat's projection from the session, so the same view the
    // socket publishes below has to be installed before anything can be rendered.
    await installLink()
    const events: HostChatEvent[] = []
    const views: HostView[] = []
    transport.subscribeHost({
      onView: (next) => views.push(next),
      onEvents: (list) => events.push(...(list as HostChatEvent[])),
      onStatus: () => undefined,
    })

    const connected = transport.connect()
    sockets[0]!.onopen?.({})
    sockets[0]!.receive({ type: 'AUTHENTICATED', accountId: 'account-1', protocolVersion: 3 })
    await connected
    sockets[0]!.receive({ type: 'SUBSCRIBED', matchId: 'match-1', stateVersion: 1 })
    sockets[0]!.receive({ type: 'STATE', matchId: 'match-1', stateVersion: 1, view: view() })

    // One letter in, one echo of our own out: the two lines the panel must keep.
    sockets[0]!.receive({
      type: 'LETTER',
      playerId: 'p2',
      nickname: 'Watson',
      recipientId: 'p1',
      text: 'the key is under the clock',
    })
    sockets[0]!.receive({ type: 'LETTER', playerId: 'p1', recipientId: 'p2', text: 'understood' })
    expect(events).toHaveLength(2)

    await act(async () => {
      useSession.setState({ chat: events })
    })
    renderPanel()
    expect(letters()).toHaveLength(2)
    expect(bodies()[0]).toContain('Watson')
    expect(bodies()[0]).toContain('the key is under the clock')

    // The drop, then the scheduled reconnect the transport already implements.
    sockets[0]!.onclose?.({})
    await act(async () => {
      clock.runNext()
      await Promise.resolve()
    })
    expect(sockets).toHaveLength(2)
    sockets[1]!.onopen?.({})
    expect(sockets[1]!.frames()[0]).toEqual({ type: 'AUTH', accessToken: 'dga_token' })
    sockets[1]!.receive({ type: 'AUTHENTICATED', accountId: 'account-1', protocolVersion: 3 })
    expect(sockets[1]!.frames()[1]).toEqual({ type: 'SUBSCRIBE', code: 'DG-0042' })
    sockets[1]!.receive({ type: 'SUBSCRIBED', matchId: 'match-1', stateVersion: 2 })
    sockets[1]!.receive({ type: 'STATE', matchId: 'match-1', stateVersion: 2, view: view() })

    // The server re-sent no letter, so the client invents none: still two events,
    // still two visible lines, still the same recipient and body.
    expect(events).toHaveLength(2)
    expect(views.length).toBeGreaterThanOrEqual(2)
    expect(letters()).toHaveLength(2)
    expect(bodies()[1]).toContain('Watson')
    expect(letters()[1]!.querySelector('p.dg-missive__text')?.textContent).toBe('understood')
    expect(new Set(letters().map((item) => item.textContent)).size).toBe(2) // no duplicate line
    transport.close()
  })
})

describe('a case ends; its letters do not follow the player into the next one', () => {
  it('clears the private history on leaving, and writes nothing to storage', async () => {
    await installLink()
    await act(async () => {
      useSession.setState({
        chat: [
          letter({ id: 'old-1', recipientId: 'p2', text: 'sealed under the clock' }),
          letter({ id: 'old-2', senderId: 'p3', senderNickname: 'Moriarty', recipientId: 'p1', text: 'I know' }),
        ],
      })
    })
    renderPanel()
    expect(letters()).toHaveLength(2)

    await act(async () => {
      useSession.getState().goHome()
    })
    expect(useSession.getState().chat).toHaveLength(0)

    // A new case, same seat: the panel is empty and the old words are gone.
    await installLink({ roomPin: 'DG-0099' })
    expect(letters()).toHaveLength(0)
    expect(screen.getByTestId('chat-messages').textContent).toContain('No letters yet')
    expect(document.body.textContent).not.toContain('sealed under the clock')
    expect(document.body.textContent).not.toContain('I know')

    // Nothing was persisted to make that work, in either direction: a restart
    // starts empty because there is nothing to restore, not because it was cleaned.
    const stored = JSON.stringify({ ...localStorage, ...sessionStorage })
    expect(stored).not.toContain('sealed under the clock')
    expect(stored).not.toContain('I know')
  })
})

describe('handwriting belongs to the hand that wrote it', () => {
  const PACKAGE = {
    id: 'letter',
    questions: ['Which train?', 'چه کسی چراغ را خاموش کرد؟', 'Who held the key?'],
    answers: ['The night train', 'The pianist', 'Nobody admits it'],
  }

  it('carries both hands on an original, a shared copy and a public dossier', async () => {
    const user = userEvent.setup()
    const ink = ['sig-roman', 'sig-poster']
    await installLink({
      receivedPackages: [PACKAGE],
      exchange: {
        match: 'case',
        offers: [],
        files: [{ peer: 'p2', questions: PACKAGE.questions, answers: PACKAGE.answers }],
      },
      publiclyRevealedPackages: [
        {
          packageId: 'revealed-1',
          eliminatedPlayerNickname: 'Nadia',
          questions: ['Who paid for the room?', 'Where was the coat?', 'What time was it?'],
          answers: ['A stranger', 'By the door', 'Just after two'],
        },
      ],
      hands: {
        letter: ink,
        // The server keys a granted copy by its visible id, and publishes no
        // seat-to-style directory (`Exchange.kt`): only visible dossier ids.
        'shared:p2': ink,
        'revealed-1': ['sig-calligraphic', 'sig-typewriter'],
      },
    })
    render(
      <I18nextProvider i18n={i18n}>
        <InvestigationScreen />
      </I18nextProvider>,
    )

    // The original this seat holds: the question in one hand, the answer in another.
    expect(screen.getByText('Which train?').getAttribute('data-signature')).toBe('sig-roman')
    expect(screen.getByText('The night train').getAttribute('data-signature')).toBe('sig-poster')

    // A public dossier: the same two rules, different hands.
    const revealed = screen.getByText('Who paid for the room?')
    expect(revealed.getAttribute('data-signature')).toBe('sig-calligraphic')
    expect(screen.getByText('A stranger').getAttribute('data-signature')).toBe('sig-typewriter')

    // The shared copy, reached the way a player reaches it: Evidence, then its tab.
    await user.click(screen.getAllByRole('button', { name: 'Evidence' })[0]!)
    await user.click(screen.getByRole('button', { name: /Shared by Watson/ }))
    const sharedPaper = document.querySelector('article.case-paper') as HTMLElement
    expect(sharedPaper).not.toBeNull()
    const sharedQuestion = within(sharedPaper).getByText('Which train?')
    const sharedAnswer = within(sharedPaper).getByText('The night train')
    expect(sharedQuestion.getAttribute('data-signature')).toBe('sig-roman')
    expect(sharedAnswer.getAttribute('data-signature')).toBe('sig-poster')
  })

  it('attaches no identity when a hand is missing or not an eligible style', async () => {
    // A style the app has no font for is not passed through to the DOM: the
    // parser keeps only the four eligible ids and leaves the rest undefined.
    const forged = parseHostView(
      view({ hands: { letter: ['sig-roman', 'sig-somebody-else'], 'p9-private': ['sig-poster', 'sig-poster'] } }),
    )
    expect(forged?.hands?.letter).toEqual(['sig-roman', undefined])
    expect(forged?.hands?.['p9-private']).toEqual(['sig-poster', 'sig-poster'])

    await installLink({
      hands: { letter: ['sig-roman', 'sig-somebody-else'] },
      receivedPackages: [
        {
          id: 'letter',
          questions: ['Which train?', 'چه کسی چراغ را خاموش کرد؟', 'Who held the key?'],
          answers: ['The night train', 'The pianist', 'Nobody admits it'],
        },
      ],
    })
    render(
      <I18nextProvider i18n={i18n}>
        <InvestigationScreen />
      </I18nextProvider>,
    )

    expect(screen.getByText('Which train?').getAttribute('data-signature')).toBe('sig-roman')
    // The invalid style produced no attribute at all — not a fallback, and never
    // another player's hand.
    expect(screen.getByText('The night train').hasAttribute('data-signature')).toBe(false)
    expect(document.querySelector('[data-signature="sig-somebody-else"]')).toBeNull()
    expect(document.querySelector('[data-signature="sig-poster"]')).toBeNull()

    // One author writes every question and one answerer every answer, so the
    // missing hand is missing on all three answers — nothing is invented for the
    // ones with no style of their own.
    expect(screen.getByText('Who held the key?').getAttribute('data-signature')).toBe('sig-roman')
    expect(screen.getByText('Nobody admits it').hasAttribute('data-signature')).toBe(false)
    expect(screen.getByText('The pianist').hasAttribute('data-signature')).toBe(false)
  })

  it('keeps a mixed Persian/English paper readable in both directions', async () => {
    await act(async () => {
      await setLanguage('fa')
    })
    await installLink({
      hands: { letter: ['sig-calligraphic', 'sig-typewriter'] },
      receivedPackages: [
        {
          id: 'letter',
          questions: ['چه کسی چراغ را خاموش کرد؟', 'Who held the key?', 'Where was the coat?'],
          answers: ['پیانیست باشگاه', 'Nobody admits it', 'By the door'],
        },
      ],
    })
    render(
      <I18nextProvider i18n={i18n}>
        <InvestigationScreen />
      </I18nextProvider>,
    )

    const persian = screen.getByText('چه کسی چراغ را خاموش کرد؟')
    const english = screen.getByText('Who held the key?')
    expect(persian.getAttribute('data-signature')).toBe('sig-calligraphic')
    expect(english.getAttribute('data-signature')).toBe('sig-calligraphic')
    // Both sides keep dir="auto" so each line resolves its own direction.
    expect(persian.getAttribute('dir')).toBe('auto')
    expect(english.getAttribute('dir')).toBe('auto')
    expect(screen.getByText('Nobody admits it').getAttribute('data-signature')).toBe('sig-typewriter')
    expect(document.documentElement.dir).toBe('rtl')
  })
})
