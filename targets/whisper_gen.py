# whisper64.exe (mission "Script the tools"): writes src/whisper64_data.h, the encrypted string table.
# Not one message of the program is readable in the file; every use goes through S(number).
#   python whisper_gen.py
import os

STRINGS = [
    'Whisper 64 - Blinksoft secure notes',            # 0  banner, printed in a loop
    'build 4.2.117 (retail)',                         # 1
    '------------------------------------',           # 2
    'Password: ',                                     # 3
    'Wrong password.',                                # 4
    'Access granted. Opening the vault...',           # 5
    'tuesday-is-patch-day',                           # 6  the password
    '--crew-diag',                                    # 7  the hidden switch
    'diagnostics mode',                               # 8
    'licence server: lic.blinksoft.example/v2/activate',   # 9
    'update channel: beta-ring-3',                    # 10
    'registry: HKCU\\Software\\Blinksoft\\Whisper',   # 11
    'key file: %APPDATA%\\Blinksoft\\whisper.key',    # 12
    'vault: 3 notes',                                 # 13
    'note 1: the master key is under the plant',      # 14
    'note 2: call patchwork about the dongle',        # 15
    'note 3: never ship the debug build',             # 16
    'This build has expired. Contact sales.',         # 17 only after 2031
    'debugger found, bye',                            # 18 only under a debugger
    'usage: whisper64.exe [options]',                 # 19 only with a wrong option
    'BLINK-INTERNAL-7731',                            # 20 never used by any code path that runs
    'support@blinksoft.example',                      # 21 same
]


def rol8(v, n): return ((v << n) | (v >> (8 - n))) & 0xFF
def ror8(v, n): return ((v >> n) | (v << (8 - n))) & 0xFF


def key_of(i): return (0x3D + i * 0x1B) & 0xFF          # every string has its own key


def encrypt(text, k):
    return bytes(ror8((c + k + i * 5) & 0xFF, 3) ^ k ^ 0xA5 for i, c in enumerate(text.encode('latin-1')))


def decrypt(data, k):
    return bytes((rol8(e ^ k ^ 0xA5, 3) - k - i * 5) & 0xFF for i, e in enumerate(data)).decode('latin-1')


def main():
    blob, table = b'', []
    for i, s in enumerate(STRINGS):
        k = key_of(i); e = encrypt(s, k); assert decrypt(e, k) == s
        table.append((len(blob), len(e), k)); blob += e
    out = ['/* written by whisper_gen.py: do not edit */',
           '#define NSTR %d' % len(STRINGS),
           'static const struct { unsigned short off; unsigned char len; unsigned char key; } TAB[NSTR] = {',
           '    ' + ', '.join('{ %d, %d, 0x%02X }' % t for t in table), '};',
           'static const unsigned char CRYPT[%d] = {' % len(blob)]
    for i in range(0, len(blob), 16): out.append('    ' + ', '.join('0x%02X' % b for b in blob[i:i + 16]) + ',')
    out.append('};')
    here = os.path.dirname(os.path.abspath(__file__))
    open(os.path.join(here, 'src', 'whisper64_data.h'), 'w', newline='\n').write('\n'.join(out) + '\n')
    print('%d strings, %d bytes' % (len(STRINGS), len(blob)))


if __name__ == '__main__':
    main()
