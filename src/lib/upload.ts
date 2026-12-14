import type { Step } from '@/content/types'

// The checks read offsets straight from the upload, so a truncated or hand-edited file can make them throw.
export function checkUpload(step: Extract<Step, { kind: 'upload' }>, bytes: Uint8Array): string | null {
  try {
    return step.check(bytes)
  } catch (e) {
    console.error(e)
    return 'That file is damaged: its headers point past its end. Hand in the whole file you saved.'
  }
}
