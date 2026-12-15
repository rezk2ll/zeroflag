// A hex editor for one file of the Vault, the way HxD shows it: go to an offset, look, overwrite. The result is judged like an upload.
import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { fetchBin } from '@/lib/bin'
import { cn } from '@/lib/utils'

const h2 = (b: number) => b.toString(16).toUpperCase().padStart(2, '0')
const ROWS = 12

/** "90 90", "9090" or "B8 01 00 00 00 C3" → bytes; null when it is not hex pairs */
export function parseBytes(text: string): number[] | null {
  const t = text.replace(/\s+/g, '')
  if (!t || t.length % 2 || !/^[0-9a-f]+$/i.test(t)) return null
  return Array.from({ length: t.length / 2 }, (_, k) => parseInt(t.slice(k * 2, k * 2 + 2), 16))
}

/** the first place at or after `from` where `pat` occurs, wrapping round to the start; -1 when nowhere */
export function findBytes(data: Uint8Array, pat: number[], from: number): number {
  const at = (i: number) => pat.every((b, j) => data[i + j] === b)
  for (let n = 0; n + pat.length <= data.length; n++) {
    const i = (from + n) % data.length
    if (i + pat.length <= data.length && at(i)) return i
  }
  return -1
}

export default function HexEditor({ binary, onCheck }: { binary: string; onCheck: (bytes: Uint8Array) => void }) {
  const [orig, setOrig] = useState<Uint8Array | null>(null)
  const [data, setData] = useState<Uint8Array | null>(null)
  const [err, setErr] = useState('')
  const [at, setAt] = useState(0)
  const [go, setGo] = useState('')
  const [seek, setSeek] = useState('')
  const [put, setPut] = useState('')
  const [note, setNote] = useState('')

  useEffect(() => {
    let alive = true
    fetchBin(binary)
      .then((d) => {
        if (!alive) return
        setOrig(d)
        setData(d.slice())
      })
      .catch((e: Error) => alive && setErr(e.message))
    return () => {
      alive = false
    }
  }, [binary])

  if (err) return <div className="rounded-xl border p-6 text-sm text-destructive">{err}</div>
  if (!data || !orig) return <div className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">Loading {binary}…</div>

  const top = Math.max(0, Math.min(Math.floor(at / 16) * 16 - 0x40, Math.floor((data.length - 1) / 16) * 16 - (ROWS - 1) * 16))
  const goTo = () => {
    const n = parseInt(go.replace(/^0x/i, ''), 16)
    if (!/^(0x)?[0-9a-f]+$/i.test(go.trim()) || n >= data.length) return setNote(`There is no offset ${go || '(empty)'} in this file: it has ${data.length.toString(16).toUpperCase()} bytes.`)
    setAt(n)
    setNote('')
  }
  const find = () => {
    const b = parseBytes(seek)
    if (!b) return setNote('Search for bytes as hex pairs, like 72 2D 02 00 70.')
    const i = findBytes(data, b, at + 1)
    if (i < 0) return setNote(`${b.map(h2).join(' ')} is nowhere in this file.`)
    setAt(i)
    setNote(`Found at ${i.toString(16).toUpperCase()}.`)
  }
  const write = () => {
    const b = parseBytes(put)
    if (!b) return setNote('Type bytes as hex pairs, like 90 90.')
    if (at + b.length > data.length) return setNote('That runs past the end of the file.')
    const next = data.slice()
    next.set(b, at)
    setData(next)
    setNote(`Wrote ${b.map(h2).join(' ')} at ${at.toString(16).toUpperCase()}.`)
  }
  const save = () => {
    const url = URL.createObjectURL(new Blob([new Uint8Array(data)], { type: 'application/octet-stream' }))
    const a = document.createElement('a')
    a.href = url
    a.download = binary
    a.click()
    URL.revokeObjectURL(url)
  }
  const changed = data.some((b, k) => b !== orig[k])

  return (
    <div className="space-y-2 rounded-xl border bg-card p-3 font-mono text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-muted-foreground">{binary}</span>
        <Input value={go} onChange={(e) => setGo(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && goTo()} placeholder="offset, hex" className="h-8 w-32" spellCheck={false} aria-label="Go to offset" />
        <Button size="sm" variant="outline" onClick={goTo}>
          Go to
        </Button>
        <Input value={seek} onChange={(e) => setSeek(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && find()} placeholder="bytes, hex" className="h-8 w-44" spellCheck={false} aria-label="Find bytes" />
        <Button size="sm" variant="outline" onClick={find}>
          Find
        </Button>
      </div>
      <div className="overflow-x-auto">
        <table className="text-xs leading-5">
          <tbody>
            {Array.from({ length: ROWS }, (_, r) => top + r * 16)
              .filter((o) => o < data.length)
              .map((o) => (
                <tr key={o}>
                  <td className="pr-3 text-muted-foreground">{o.toString(16).toUpperCase().padStart(8, '0')}</td>
                  {Array.from({ length: 16 }, (_, k) => o + k).map((p) => (
                    <td key={p} className="px-0.5">
                      {p < data.length && (
                        <button
                          onClick={() => setAt(p)}
                          className={cn('px-0.5', p === at && 'bg-primary text-primary-foreground', p !== at && data[p] !== orig[p] && 'text-red-500', k8(p) && 'ml-1.5')}
                        >
                          {h2(data[p])}
                        </button>
                      )}
                    </td>
                  ))}
                  <td className="pl-3 whitespace-pre text-muted-foreground">
                    {Array.from(data.subarray(o, o + 16), (b) => (b >= 0x20 && b < 0x7f ? String.fromCharCode(b) : '.')).join('')}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span>
          at <span className="text-primary">{at.toString(16).toUpperCase()}</span> write
        </span>
        <Input value={put} onChange={(e) => setPut(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && write()} placeholder="90 90" className="h-8 w-48" spellCheck={false} aria-label="Bytes to write" />
        <Button size="sm" variant="outline" onClick={write}>
          Write
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={!changed}
          onClick={() => {
            setData(orig.slice())
            setNote('Back to the original file.')
          }}
        >
          Undo all
        </Button>
        <Button size="sm" variant="ghost" disabled={!changed} onClick={save}>
          <Download /> Save the file
        </Button>
        <Button size="sm" disabled={!changed} onClick={() => onCheck(data)}>
          Hand it in
        </Button>
      </div>
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
    </div>
  )
}

const k8 = (p: number) => p % 16 === 8
