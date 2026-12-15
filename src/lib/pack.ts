// How the built site serves the Windows targets. Antivirus engines and browser safe-browsing scanners judge a
// domain by the executables it serves, and packed, unsigned crackmes look like malware to them. So the build never
// ships a bare .exe: students download a password zip, and the in-page debugger fetches a scrambled copy.

export const ZIP_PASSWORD = 'zeroflag'
export const isPe = (file: string) => /\.(exe|dll|sys)$/i.test(file)

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c
})
const crcByte = (c: number, b: number) => (c >>> 8) ^ CRC[(c ^ b) & 0xff]
export const crc32 = (data: Uint8Array) => (data.reduce(crcByte, 0xffffffff) ^ 0xffffffff) >>> 0

/** the scrambled copy is the file XORed with a running key: no MZ header, no PE layout, nothing a scanner parses */
export function scramble(data: Uint8Array) {
  const out = new Uint8Array(data.length)
  for (let i = 0; i < data.length; i++) out[i] = data[i] ^ ((i * 167 + 0x5a) & 0xff)
  return out
}

/** traditional PKWARE encryption: weak, and all a password zip needs to keep scanners out */
function zipCrypto(password: string) {
  let k0 = 0x12345678
  let k1 = 0x23456789
  let k2 = 0x34567890
  const update = (b: number) => {
    k0 = crcByte(k0, b)
    k1 = (Math.imul((k1 + (k0 & 0xff)) >>> 0, 134775813) + 1) >>> 0
    k2 = crcByte(k2, k1 >>> 24)
  }
  for (const ch of password) update(ch.charCodeAt(0))
  const key = () => {
    const t = (k2 | 2) & 0xffff
    return ((t * (t ^ 1)) >>> 8) & 0xff
  }
  return {
    encrypt: (p: number) => {
      const c = p ^ key()
      update(p)
      return c
    },
    decrypt: (c: number) => {
      const p = c ^ key()
      update(p)
      return p
    },
  }
}

/** a zip holding one stored (uncompressed) file, encrypted with `password` */
export function passwordZip(name: string, data: Uint8Array, password = ZIP_PASSWORD, salt = crypto.getRandomValues(new Uint8Array(11))) {
  const crc = crc32(data)
  const z = zipCrypto(password)
  const body = new Uint8Array(12 + data.length)
  ;[...salt, crc >>> 24].forEach((b, i) => (body[i] = z.encrypt(b)))
  data.forEach((b, i) => (body[12 + i] = z.encrypt(b)))

  const fname = new TextEncoder().encode(name)
  // version 2.0, encrypted, stored, 1980-01-01 00:00
  const common = (v: DataView, at: number) => {
    v.setUint16(at, 20, true)
    v.setUint16(at + 2, 1, true)
    v.setUint16(at + 4, 0, true)
    v.setUint16(at + 6, 0, true)
    v.setUint16(at + 8, 0x21, true)
    v.setUint32(at + 10, crc, true)
    v.setUint32(at + 14, body.length, true)
    v.setUint32(at + 18, data.length, true)
    v.setUint16(at + 22, fname.length, true)
  }
  const local = new DataView(new ArrayBuffer(30))
  local.setUint32(0, 0x04034b50, true)
  common(local, 4)
  const central = new DataView(new ArrayBuffer(46))
  central.setUint32(0, 0x02014b50, true)
  central.setUint16(4, 20, true)
  common(central, 6)
  const end = new DataView(new ArrayBuffer(22))
  const cdAt = 30 + fname.length + body.length
  end.setUint32(0, 0x06054b50, true)
  end.setUint16(8, 1, true)
  end.setUint16(10, 1, true)
  end.setUint32(12, 46 + fname.length, true)
  end.setUint32(16, cdAt, true)

  const parts = [new Uint8Array(local.buffer), fname, body, new Uint8Array(central.buffer), fname, new Uint8Array(end.buffer)]
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  parts.reduce((at, p) => (out.set(p, at), at + p.length), 0)
  return out
}

/** reads back the one file of a zip from passwordZip; null on a wrong password */
export function openPasswordZip(zip: Uint8Array, password = ZIP_PASSWORD) {
  const v = new DataView(zip.buffer, zip.byteOffset, zip.byteLength)
  const crc = v.getUint32(14, true)
  const size = v.getUint32(22, true)
  const start = 30 + v.getUint16(26, true)
  const z = zipCrypto(password)
  const head = zip.subarray(start, start + 12).map(z.decrypt)
  if (head[11] !== crc >>> 24) return null
  const data = zip.subarray(start + 12, start + 12 + size).map(z.decrypt)
  return crc32(data) === crc ? data : null
}
