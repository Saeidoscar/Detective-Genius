import { expect, it } from 'vitest'
import { pcAddress } from '../pcAddress'

it('accepts private PC shorthand and rejects invalid ports, credentials and public HTTP', () => {
  const cases: [string, string | null][] = [["192.168.0.2","http://192.168.0.2:8080"],
    ["۱۰.۰.۰.۲:۸۰۹۰","http://10.0.0.2:8090"],
    ["172.31.0.1","http://172.31.0.1:8080"],
    ["172.32.0.1",null],
    ["192.168.1.256",null],
    ["10.1.1.1:0",null],
    ["10.1.1.1:65536",null],
    ["http://127.0.0.1:8080","http://127.0.0.1:8080"],
    ["https://example.org/","https://example.org"],
    ["https://x:y@example.org",null],
    ["https://example.org/path",null],
    ["http://example.org",null]]
  for (const [raw, expected] of cases) expect(pcAddress(raw)).toBe(expected)
})
