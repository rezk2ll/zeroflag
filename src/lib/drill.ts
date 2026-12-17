/** instruction names a student may type where a byte was asked for */
const MNEMONIC = /^(jmp|je|jz|jne|jnz|jl|jle|jg|jge|ja|jb|nop|ret|call|mov|cmp|test|xor|push|pop|int3)( |$)/

/** `given` is the decimal spelling of the hex `answer`, and not just the same digits */
export function decimalOfHex(given: string, answer: string) {
  const g = given.trim()
  return /^[0-9]+$/.test(g) && /^[0-9a-f]+$/i.test(answer) && Number(g) === parseInt(answer, 16) && g !== answer
}

/**
 * What a wrong quick-drill answer gets told. `given` and `answer` are already normalised (lower case, no 0x).
 * The round's hint stays behind the hint button: said here too, it showed twice.
 */
export function missText(ask: string, given: string, answer: string) {
  if (!given) return 'Nothing typed yet.'
  const wantsHex = /\bin hex\b/i.test(ask) && /^[0-9a-f]+$/.test(answer)
  if (wantsHex && /^[0-9]+$/.test(given) && Number(given) === parseInt(answer, 16))
    return `Right number, wrong base: ${given} is the decimal value. Write it in hex.`
  const wantsBytes = /^[0-9a-f]{2}( [0-9a-f]{2})*$/.test(answer)
  if (wantsBytes && MNEMONIC.test(given)) return `That is the instruction's name. This one wants its byte: what does a hex editor show for ${given.split(' ')[0]}?`
  return 'Not yet. Try again: wrong answers cost nothing.'
}

/** a drill answer as it is compared and shown: lower case, no 0x or trailing h, no leading zeros, single spaces */
export function normAnswer(s: string) {
  return s.trim().toLowerCase().replace(/^0x/, '').replace(/h$/, '').replace(/^0+(?=.)/, '').replace(/\s+/g, ' ')
}

/** right or wrong. Spaces never decide it: `03000000` is the same four bytes as `03 00 00 00`. */
export function sameAnswer(given: string, answer: string) {
  const tight = (t: string) => normAnswer(t).replace(/ /g, '')
  return tight(given) === tight(answer)
}
