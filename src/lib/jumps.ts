export type Row = { addr: number; target: number | null; flow: string }
export type Cell = { ch: string; hot: boolean }

/**
 * The arrow gutter beside the disassembly, as x64dbg draws it: one lane per jump whose target is on screen,
 * shortest jumps nearest the code, `lanes` at most. `hot` is the jump about to be taken.
 */
export function jumpGutter(rows: Row[], hot: number | null, lanes = 3): Cell[][] {
  const at = new Map(rows.map((r, i) => [r.addr, i]))
  const arrows = rows
    .map((r, from) => ({ from, to: r.target === null || !/^j/.test(r.flow) ? undefined : at.get(r.target), hot: r.addr === hot }))
    .filter((a): a is { from: number; to: number; hot: boolean } => a.to !== undefined && a.to !== a.from)
    .map((a) => ({ ...a, lo: Math.min(a.from, a.to), hi: Math.max(a.from, a.to) }))
    // the jump about to be taken claims a lane first, so it is never the one dropped
    .sort((a, b) => Number(b.hot) - Number(a.hot) || a.hi - a.lo - (b.hi - b.lo))

  const width = lanes + 2
  const grid: Cell[][] = rows.map(() => Array.from({ length: width }, () => ({ ch: ' ', hot: false })))
  const used: { lo: number; hi: number }[][] = Array.from({ length: lanes }, () => [])
  // a jump that starts or ends on another jump's row shares that row: its horizontal keeps the other's corner and head
  const join: Record<string, string> = { '│': '┼', '┼': '┼', '┌': '┬', '┬': '┬', '└': '┴', '┴': '┴', '►': '►' }
  const put = (r: number, c: number, ch: string, hot: boolean) => {
    const cell = grid[r][c]
    cell.ch = ch === '─' ? (join[cell.ch] ?? ch) : cell.ch === '─' ? (join[ch] ?? ch) : ch
    cell.hot ||= hot
  }

  for (const a of arrows) {
    const lane = used.findIndex((spans) => spans.every((s) => s.hi < a.lo || s.lo > a.hi))
    if (lane < 0) continue
    used[lane].push(a)
    const col = lanes - 1 - lane
    for (let r = a.lo; r <= a.hi; r++) {
      if (r === a.lo) put(r, col, '┌', a.hot)
      else if (r === a.hi) put(r, col, '└', a.hot)
      else put(r, col, '│', a.hot)
    }
    for (const r of [a.lo, a.hi]) for (let c = col + 1; c < width; c++) put(r, c, c === width - 1 && r === a.to ? '►' : '─', a.hot)
  }
  return grid
}
