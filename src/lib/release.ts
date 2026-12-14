/** Release numbers in the order missions were cleared: the crew's #001, #002… Same-day releases follow the curriculum. */
export function releaseNumbers(order: string[], done: Record<string, { at: string }>): Record<string, number> {
  const ids = order.filter((id) => done[id])
  ids.sort((a, b) => done[a].at.localeCompare(done[b].at) || order.indexOf(a) - order.indexOf(b))
  return Object.fromEntries(ids.map((id, i) => [id, i + 1]))
}

export function textBar(pct: number, width: number) {
  const full = Math.round((Math.min(Math.max(pct, 0), 100) / 100) * width)
  return '█'.repeat(full) + '░'.repeat(width - full)
}
