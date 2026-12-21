import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearResume,
  parseResume,
  readResume,
  RESUME_KEY,
  RESUME_TTL_MS,
  saveResume,
} from '../state/resume'

const record = {
  address: '192.168.1.5:8099',
  nickname: 'Watson',
  playerId: 'p_ASSIGNED',
  roomCode: 'DG-1',
}

describe('resume record', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('round-trips the address, nickname and host-assigned id', () => {
    saveResume(record, 1_000)
    expect(readResume(1_000)).toEqual({ ...record, savedAt: 1_000 })
  })

  it('is not stored without a playerId when the host never assigned one', () => {
    saveResume({ ...record, playerId: null }, 1_000)
    expect(readResume(1_000)?.playerId).toBeNull()
  })

  it('expires, because a room from yesterday is not a room you are in', () => {
    saveResume(record, 1_000)
    expect(readResume(1_000 + RESUME_TTL_MS - 1)).not.toBeNull()
    expect(readResume(1_000 + RESUME_TTL_MS + 1)).toBeNull()
    // ... and an expired record is removed, not left to be re-read.
    expect(localStorage.getItem(RESUME_KEY)).toBeNull()
  })

  it('discards a record from the future rather than trusting the clock', () => {
    saveResume(record, 5_000)
    expect(readResume(1_000)).toBeNull()
  })

  it('discards malformed or foreign data instead of throwing', () => {
    for (const junk of ['', 'not json', '[]', '{}', '{"v":2}', '{"v":1,"address":"","nickname":"x","roomCode":"","savedAt":1}', '{"v":1,"address":"a","nickname":"n","roomCode":"r","savedAt":"soon"}']) {
      localStorage.setItem(RESUME_KEY, junk)
      expect(readResume(1_000), junk).toBeNull()
    }
    expect(localStorage.getItem(RESUME_KEY)).toBeNull()
  })

  it('parses only the shape it wrote', () => {
    expect(parseResume(JSON.stringify({ v: 1, ...record, savedAt: 1 }))).not.toBeNull()
    expect(parseResume(JSON.stringify({ v: 1, ...record, savedAt: 1, playerId: 42 }))).toBeNull()
  })

  it('survives storage that throws (private mode, locked WebView)', () => {
    const getItem = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })
    expect(readResume(1_000)).toBeNull()
    getItem.mockRestore()

    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota')
    })
    expect(() => saveResume(record, 1_000)).not.toThrow()
    setItem.mockRestore()
  })

  it('forgets on request', () => {
    saveResume(record, 1_000)
    clearResume()
    expect(readResume(1_000)).toBeNull()
  })
})
