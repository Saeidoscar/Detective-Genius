import { beforeEach, describe, expect, it, vi } from 'vitest'
import { displayAddress, joinLanRoom, leaveLan, normaliseHostAddress, DEFAULT_HOST_PORT } from '../state/lanJoin'
import { readResume } from '../state/resume'
import { useSession } from '../state/session'
import type { MatchTransport, MatchView } from '../transport/types'

const view: MatchView = {
  roomCode: 'DG-1',
  phase: 'lobby',
  round: 1,
  secondsLeft: null,
  players: [{ id: 'p_ASSIGNED', nickname: 'Guest', avatarId: 'owl', isHost: false, isReady: false, isEliminated: false }],
  youId: 'p_ASSIGNED',
}

function fakeTransport(behaviour: 'ok' | 'refuse') {
  const calls: string[] = []
  let emit: ((v: MatchView) => void) | null = null
  const transport: MatchTransport = {
    connect: async () => {
      calls.push('connect')
      if (behaviour === 'refuse') throw new Error('join failed: HTTP 0')
    },
    subscribeStatus: (onStatus) => {
      calls.push('subscribeStatus')
      onStatus('connected')
      return () => calls.push('unsubscribeStatus')
    },
    subscribe: (onView) => {
      calls.push('subscribe')
      emit = onView
      return () => calls.push('unsubscribe')
    },
    send: () => calls.push('send'),
    close: () => calls.push('close'),
  }
  return { transport, calls, emit: () => emit?.(view) }
}

describe('normaliseHostAddress', () => {
  it('accepts the forms a guest will actually type', () => {
    expect(normaliseHostAddress('192.168.1.5')).toBe(`http://192.168.1.5:${DEFAULT_HOST_PORT}`)
    expect(normaliseHostAddress(' 192.168.1.5:9000 ')).toBe('http://192.168.1.5:9000')
    expect(normaliseHostAddress('http://192.168.43.1:8099')).toBe('http://192.168.43.1:8099')
    expect(normaliseHostAddress('http://192.168.43.1:8099/')).toBe('http://192.168.43.1:8099')
    expect(normaliseHostAddress('192.168.43.1/join')).toBe('http://192.168.43.1:8099')
    expect(normaliseHostAddress('host.local:8099')).toBe('http://host.local:8099')
  })

  it('rejects what is not an address instead of guessing', () => {
    for (const bad of ['', '   ', 'http://', '192.168.1.5:abc', '192.168.1.5:0', '192.168.1.5:99999', '999.1.1.1', 'a:b:c', '-bad-']) {
      expect(normaliseHostAddress(bad), bad).toBeNull()
    }
  })
})

describe('joinLanRoom', () => {
  beforeEach(() => {
    leaveLan()
    useSession.setState({ screen: 'home', roomCode: null, match: null, connectionError: null })
  })

  it('connects, subscribes, and routes the host view into session state', async () => {
    const { transport, calls, emit } = fakeTransport('ok')
    const result = await joinLanRoom('192.168.1.5', 'Guest', { createTransport: () => transport })

    expect(result).toEqual({ ok: true })
    expect(calls).toContain('connect')
    expect(calls).toContain('subscribe')

    emit()
    expect(useSession.getState().match?.roomCode).toBe('DG-1')
    expect(useSession.getState().screen).toBe('lobby')
  })

  it('reports an unreachable host without leaving a dead transport behind', async () => {
    const { transport, calls } = fakeTransport('refuse')
    const result = await joinLanRoom('192.168.1.5', 'Guest', { createTransport: () => transport })

    expect(result).toEqual({ ok: false, reason: 'unreachable' })
    expect(calls).toContain('close')
    expect(useSession.getState().screen).toBe('home')
  })

  it('remembers where it was once the host has answered (CLI-2)', async () => {
    const { transport, emit } = fakeTransport('ok')
    await joinLanRoom('192.168.1.5', 'Guest', { createTransport: () => transport, desiredPlayerId: 'p_OLD' })
    // Nothing is remembered before the host says anything: an address that never
    // worked must not be offered back on the next launch.
    expect(readResume()).toBeNull()

    emit()
    const remembered = readResume()
    expect(remembered?.address).toBe('192.168.1.5:8099')
    expect(remembered?.nickname).toBe('Guest')
    expect(remembered?.roomCode).toBe('DG-1')
    expect(remembered?.playerId).toBe('p_OLD')
  })

  it('forgets the room when the player leaves it', async () => {
    const { transport, emit } = fakeTransport('ok')
    await joinLanRoom('192.168.1.5', 'Guest', { createTransport: () => transport })
    emit()
    expect(readResume()).not.toBeNull()

    leaveLan()
    expect(readResume()).toBeNull()
  })

  it('shows the address in the form a person typed it', () => {
    expect(displayAddress('http://192.168.1.5:8099')).toBe('192.168.1.5:8099')
    expect(displayAddress('http://host.local:8099/')).toBe('host.local:8099')
  })

  it('never dials an invalid address', async () => {
    const factory = vi.fn()
    const result = await joinLanRoom('not an address', 'Guest', { createTransport: factory })

    expect(result).toEqual({ ok: false, reason: 'invalid' })
    expect(factory).not.toHaveBeenCalled()
  })
})
