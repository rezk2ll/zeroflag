// Where the page finds a target. The dev server serves public/bin as it is; the built site has the zips and
// scrambled copies that the `pack` step in vite.config.ts writes in place of each Windows binary.
import { isPe, scramble } from '@/lib/pack'

const packed = (file: string) => import.meta.env.PROD && isPe(file)

/** what a download link points at */
export const binHref = (file: string) => `${import.meta.env.BASE_URL}bin/${file}${packed(file) ? '.zip' : ''}`

/** the target's own bytes, for the in-page debugger */
export async function fetchBin(file: string) {
  const r = await fetch(`${import.meta.env.BASE_URL}bin/${file}${packed(file) ? '.x' : ''}`)
  if (!r.ok) throw new Error(`${file}: ${r.status}`)
  const data = new Uint8Array(await r.arrayBuffer())
  return packed(file) ? scramble(data) : data
}
