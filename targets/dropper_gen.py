# Writes src/dropper64_cfg.h for dropper64.exe (mission "Sample from the wild"): the config, RC4-encrypted.
#   python dropper_gen.py
import os
HERE = os.path.dirname(os.path.abspath(__file__))
KEY = bytes.fromhex('4f 46 46 42 59 31 9c 27 d0 03 5e a1 77 e2 0b c4')
CONFIG = (b'c2=update.blinksoft-cdn.example:8443\n'
          b'uri=/api/v2/checkin\n'
          b'campaign=GLASS-0412\n'
          b'mutex=Local\\blnk-0412\n'
          b'stage2=%TEMP%\\blnk_stage2.bin\n'
          b'sleep=45\n')


def rc4(key, data):
    s = list(range(256)); j = 0
    for i in range(256):
        j = (j + s[i] + key[i % len(key)]) & 255; s[i], s[j] = s[j], s[i]
    out = bytearray(); i = j = 0
    for b in data:
        i = (i + 1) & 255; j = (j + s[i]) & 255; s[i], s[j] = s[j], s[i]
        out.append(b ^ s[(s[i] + s[j]) & 255])
    return bytes(out)


if __name__ == '__main__':
    arr = lambda name, data: 'static const unsigned char %s[%d] = {%s};\n' % (name, len(data), ','.join('0x%02x' % x for x in data))
    with open(os.path.join(HERE, 'src', 'dropper64_cfg.h'), 'w', newline='\n') as f:
        f.write('/* written by dropper_gen.py */\n' + arr('cfg_key', KEY) + arr('cfg_blob', rc4(KEY, CONFIG)))
    print(len(CONFIG), 'bytes of config')
