# lockbox64.exe (mission "Hook it live"): writes src/lockbox64_data.h: the scrambled machine name, the PIN's hash
# and the vault text, encrypted with a key made from the machine name and the PIN.
#   python lockbox_gen.py
import os

M = 0xFFFFFFFF
HOST = 'BLINK-QA-07'
PIN = '58213'
VAULT = 'VAULT: K7Q2-MX4D-0FF1 (gate code, building C)'


def rol(v, n): return ((v << n) | (v >> (32 - n))) & M


def fnv(data):
    h = 0x811C9DC5
    for c in data: h = ((h ^ c) * 0x01000193) & M
    return h


def pin_hash(pin):
    h = fnv(pin.encode())
    for i in range(64): h = ((rol(h, 5) ^ (h * 0x9E3779B1)) + i) & M
    return h


def stream(seed, n):
    x = seed or 1; out = []
    for _ in range(n):
        x ^= (x << 13) & M; x ^= x >> 17; x ^= (x << 5) & M
        out.append(x & 0xFF)
    return bytes(out)


def vault_key(host, pin): return fnv(host.upper().encode()) ^ ((int(pin) * 0x9E3779B1) & M)


def main():
    name = bytes(c ^ (0x5A + i * 3) & 0xFF for i, c in enumerate(HOST.encode()))
    v = VAULT.encode(); enc = bytes(a ^ b for a, b in zip(v, stream(vault_key(HOST, PIN), len(v))))
    arr = lambda b: ', '.join('0x%02X' % x for x in b)
    out = ['/* written by lockbox_gen.py: do not edit */',
           '#define NAME_LEN %d' % len(name), 'static const unsigned char NAME_X[NAME_LEN] = { %s };' % arr(name),
           '#define PIN_HASH 0x%08Xu' % pin_hash(PIN),
           '#define VAULT_LEN %d' % len(enc), 'static const unsigned char VAULT_X[VAULT_LEN] = { %s };' % arr(enc)]
    here = os.path.dirname(os.path.abspath(__file__))
    open(os.path.join(here, 'src', 'lockbox64_data.h'), 'w', newline='\n').write('\n'.join(out) + '\n')
    print('pin hash %08X, vault %d bytes' % (pin_hash(PIN), len(enc)))


if __name__ == '__main__':
    main()
