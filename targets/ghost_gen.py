# ghost64.exe (mission "No imports, no strings"): writes src/ghost64_data.h with the API hashes and the
# encrypted strings, so that the source never holds a readable API name or message.
#   python ghost_gen.py
import os

M = 0xFFFFFFFF
SEED = 0x0FF5E7ED
K0 = 0x6B10C5ED


def ror(v, n):
    return ((v >> n) | (v << (32 - n))) & M


def api_hash(name):
    """ROR-13 additive hash, the classic from shellcode, with a seed of its own"""
    h = SEED
    for c in name.encode('latin-1'):
        h = (ror(h, 13) + c) & M
    return h


def module_hash(name):
    return api_hash(name.lower())


APIS = ['NtWriteFile', 'NtTerminateProcess', 'NtQueryInformationProcess', 'RtlComputeCrc32', 'RtlUpcaseUnicodeChar']
STRINGS = {
    'BANNER': 'BlinkSync 3.1 (c) Blinksoft\n',
    'USAGE': 'usage: ghost64.exe NAME XXXXXXXX-XXXXXXXX\n',
    'GOOD1': 'Registered to ',
    'GOOD2': '. Thank you.\n',
    'BAD': 'Wrong serial.\n',
}


def encrypt(text, key):
    return bytes((c ^ (key + 7 * i)) & 0xFF for i, c in enumerate(text.encode('latin-1')))


def crc32(data):
    c = 0xFFFFFFFF
    for b in data:
        c ^= b
        for _ in range(8):
            c = (c >> 1) ^ (0xEDB88320 if c & 1 else 0)
    return c ^ 0xFFFFFFFF


def serial(name, k=K0):
    h = crc32(name.upper().encode('latin-1'))
    a = h ^ k
    b = ((((h << 11) | (h >> 21)) & M) * 0x01000193 + len(name) + k) & M
    return '%08X-%08X' % (a, b)


def header():
    out = ['/* written by ghost_gen.py, do not edit */',
           '#define SEED 0x%08Xu' % SEED, '#define K0 0x%08Xu' % K0,
           '#define H_NTDLL 0x%08Xu' % module_hash('ntdll.dll')]
    for a in APIS:
        out.append('#define H_%s 0x%08Xu' % (a, api_hash(a)))
    for i, (tag, text) in enumerate(STRINGS.items()):
        key = (0x5A + 0x31 * i) & 0xFF
        enc = encrypt(text, key)
        out.append('#define %s_KEY 0x%02X' % (tag, key))
        out.append('static const u8 S_%s[%d] = {%s};' % (tag, len(enc), ', '.join('0x%02X' % b for b in enc)))
    return '\n'.join(out) + '\n'


if __name__ == '__main__':
    here = os.path.dirname(os.path.abspath(__file__))
    open(os.path.join(here, 'src', 'ghost64_data.h'), 'w', newline='\n').write(header())
    print('ntdll.dll %08X' % module_hash('ntdll.dll'))
    for a in APIS:
        print('%-28s %08X' % (a, api_hash(a)))
    print('kestrel', serial('kestrel'))
