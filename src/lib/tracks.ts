// The jukebox: tracker modules by Drozerix, who released them into the public domain on The Mod Archive
// (modarchive.org, each file's page says "Public Domain"). The files in public/music are the originals, unchanged.

export interface Track {
  /** file name in public/music, without .xm; also what is saved as the student's choice */
  id: string
  /** the title written in the module itself */
  name: string
  /** its number on modarchive.org */
  modarchive: number
  /** first bytes of the file's SHA-256, so a swapped or damaged file fails the tests */
  sha256: string
}

export const ARTIST = 'Drozerix'

/** the three slowest first, then by how often they were downloaded */
export const TRACKS: Track[] = [
  { id: 'lost_without', name: 'Lost Without (Her)', modarchive: 177708, sha256: '12ecd5369e8d' },
  { id: 'sleepy_snow', name: 'Sleepy Snow', modarchive: 196372, sha256: 'd19083462165' },
  { id: 'alone', name: 'Alone', modarchive: 199968, sha256: '41c7f0ed7796' },
  { id: 'bubble_machine', name: 'Bubble Machine', modarchive: 176020, sha256: 'c09540f5fee6' },
  { id: 'crush', name: 'Crush', modarchive: 179581, sha256: 'ca14c44d3e70' },
  { id: 'bit_loader', name: 'Bit Loader', modarchive: 178415, sha256: '7a40f69f231e' },
  { id: 'poppy_flower_girls', name: 'Poppy Flower Girls', modarchive: 175325, sha256: '67d0575a8350' },
  { id: 'dream_candy', name: 'Dream Candy', modarchive: 178565, sha256: '0b2e7af7150d' },
  { id: 'reloaded_insanity', name: 'Reloaded insanity', modarchive: 177968, sha256: 'bef1dfda3be2' },
  { id: 'chemical_16', name: 'Chemical 16', modarchive: 177684, sha256: '2738e0028a9d' },
  { id: 'digital_rendezvous', name: 'Digital Rendezvous', modarchive: 180821, sha256: '37857a526d53' },
  { id: 'keygen_wraith', name: 'Keygen Wraith', modarchive: 207854, sha256: '48b2d6a52bca' },
]

/** a saved choice that is no longer in the list falls back to the first track */
export const trackOf = (id: string) => TRACKS.find((t) => t.id === id) ?? TRACKS[0]
export const fileOf = (t: Track) => `music/${t.id}.xm`
/** the track after (+1) or before (-1) this one; the list goes round */
export const neighbour = (id: string, step: 1 | -1) => TRACKS[(TRACKS.indexOf(trackOf(id)) + step + TRACKS.length) % TRACKS.length]
