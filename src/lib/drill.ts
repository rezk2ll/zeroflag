/**
 * What a wrong quick-drill answer gets told. `given` and `answer` are already normalised (lower case, no 0x).
 * The round's hint stays behind the hint button: said here too, it showed twice.
 */
export function missText(ask: string, given: string, answer: string) {
  if (!given) return 'Nothing typed yet.'
  const wantsHex = /\bin hex\b/i.test(ask) && /^[0-9a-f]+$/.test(answer)
  if (wantsHex && /^[0-9]+$/.test(given) && Number(given) === parseInt(answer, 16))
    return `Right number, wrong base: ${given} is the decimal value. Write it in hex.`
  return 'Not yet. Try again: wrong answers cost nothing.'
}
