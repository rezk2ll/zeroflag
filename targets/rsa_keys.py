# Makes the two RSA-1024 key pairs for rsalic64 (mission "Why keygens died") and writes src/rsalic64_key.h.
# Deterministic (seeded), so a rebuild gives the same program.
#   python rsa_keys.py
# VENDOR is Blinksoft's key: its public half is compiled into the program. Its private half stays in this
# build script, as it would stay on the vendor's build machine. CREW is the key the lesson hands to the student.
import random

E = 65537


def is_prime(n, rnd):
    if n < 2:
        return False
    for p in (2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37):
        if n % p == 0:
            return n == p
    d, r = n - 1, 0
    while d % 2 == 0:
        d //= 2
        r += 1
    for _ in range(40):
        x = pow(rnd.randrange(2, n - 1), d, n)
        if x in (1, n - 1):
            continue
        for _ in range(r - 1):
            x = pow(x, 2, n)
            if x == n - 1:
                break
        else:
            return False
    return True


def prime(bits, rnd):
    while True:
        p = rnd.getrandbits(bits) | (3 << (bits - 2)) | 1      # top two bits set: the product has 2*bits bits
        if p % E != 1 and is_prime(p, rnd):
            return p


def keypair(seed):
    rnd = random.Random(seed)
    p, q = prime(512, rnd), prime(512, rnd)
    n = p * q
    return n, pow(E, -1, (p - 1) * (q - 1)), p, q


VENDOR = keypair('blinksoft-2026')
CREW = keypair('offby1-crew-key')


def pad(name):
    """the 128-byte message for a name: 00 01 FF .. FF 00 name"""
    data = name.encode('latin-1')
    return int.from_bytes(b'\x00\x01' + b'\xff' * (125 - len(data)) + b'\x00' + data, 'big')


def sign(name, key):
    n, d = key[0], key[1]
    return '%0256X' % pow(pad(name), d, n)


if __name__ == '__main__':
    n = VENDOR[0]
    limbs = [(n >> (32 * i)) & 0xFFFFFFFF for i in range(32)]
    rows = [', '.join('0x%08X' % v for v in limbs[i:i + 4]) for i in range(0, 32, 4)]
    open('src/rsalic64_key.h', 'w', newline='\n').write(
        '/* made by rsa_keys.py: the vendor modulus, 32 limbs of 32 bits, lowest first */\n'
        'static const unsigned int MODULUS[32] = {\n    ' + ',\n    '.join(rows) + ',\n};\n')
    print('vendor N = %X' % n)
    print('crew   N = %X' % CREW[0])
