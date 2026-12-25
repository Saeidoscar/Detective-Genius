import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(() => {
  cleanup()
  // Resume offers and language choices are persisted; a test that leaves one
  // behind makes the next test render something it never asked for.
  try {
    localStorage.clear()
  } catch {
    /* storage may be mocked as throwing */
  }
  // The online door's resume record is tab-scoped (`ONL-17`); a test that joins a room leaves one
  // behind, and the next test's door would then offer a room it never joined.
  try {
    sessionStorage.clear()
  } catch {
    /* storage may be mocked as throwing */
  }
})

/**
 * jsdom ships `Blob` but not `Blob.text()`, and the app reads a picked file with
 * exactly that. Without the shim every upload path in the tests would fall into
 * its "could not read that file" branch — which is a real branch, and the tests
 * for it exercise it deliberately.
 */
if (typeof Blob.prototype.text !== 'function') {
  Blob.prototype.text = function readText(this: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result ?? ''))
      reader.onerror = () => reject(reader.error ?? new Error('read failed'))
      reader.readAsText(this)
    })
  }
}
