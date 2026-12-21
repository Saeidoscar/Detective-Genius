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
})
