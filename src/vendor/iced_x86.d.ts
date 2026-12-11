// Types for the browser copy of iced-x86 that scripts/iced-web.mjs writes.
export * from 'iced-x86'
export function initIced(bytes: BufferSource): Promise<void>
