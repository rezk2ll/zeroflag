# Proves the mission "Why keygens died" against the real program. Run from the targets folder:
#   python solutions/test_rsalic64.py bin/rsalic64.exe
import os, shutil, subprocess, sys, tempfile
here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, here)
sys.path.insert(0, os.path.dirname(here))
import rsa_keys as keys
import rsalic64_crewkey as crew
import rsalic64_patch as patcher
import rsalic64_sign as signer
import rsalic64_vendor as vendor

exe = os.path.abspath(sys.argv[1])
NAMES = ['kestrel', 'mov_eax', 'patchwork', 'abc', 'a' * 32, 'The quick brown fox']


def real(name, lic, prog=exe):
    return subprocess.run([prog, name, lic], capture_output=True, creationflags=0x08000000, timeout=60).returncode == 0


# 1. the files the lesson hands out agree with the build keys
assert vendor.N == keys.VENDOR[0] and crew.N == keys.CREW[0] and crew.D == keys.CREW[1] and crew.E == vendor.E == keys.E == 65537
assert vendor.KESTREL == int(keys.sign('kestrel', keys.VENDOR), 16)
assert vendor.N.bit_length() == 1024 and crew.N.bit_length() == 1024

# 2. the original program: genuine licences in, everything else out
for n in NAMES:
    good = keys.sign(n, keys.VENDOR)
    assert real(n, good), n
    assert not real(n, good[:-1] + ('0' if good[-1] != '0' else '1'))
    assert not real(n, signer.licence(n)), 'the original must refuse crew licences'
assert real('kestrel', '%0256X' % vendor.KESTREL) and not real('mov_eax', '%0256X' % vendor.KESTREL)
assert not real('kestrel', '0' * 256) and not real('kestrel', '1'.rjust(256, '0')) and not real('kestrel', '1' * 255)

# 3. what the lesson shows with the public key alone
m = pow(vendor.KESTREL, vendor.E, vendor.N)
assert '%0256X' % m == '0001' + 'F' * 236 + '00' + b'kestrel'.hex().upper()
assert m == signer.pad('kestrel') == keys.pad('kestrel')
assert pow(int('1' * 256, 16), vendor.E, vendor.N) & (2 ** 64 - 1) == 0x9F56FD6C85384E66      # RCX buffer at 140001327 in x64dbg
assert vendor.N & (2 ** 64 - 1) == 0xB766FCCA0A0EE35D                                         # qword at 14000F0A0 in x64dbg
assert pow(2, vendor.N - 1, vendor.N) != 1                                                    # N is not a prime
assert all(vendor.N % p for p in range(2, 1000000))                                           # and has no small factor
p, q = keys.VENDOR[2], keys.VENDOR[3]
assert p * q == vendor.N and p.bit_length() == q.bit_length() == 512
# the small example of the lesson
assert 61 * 53 == 3233 and pow(17, -1, 60 * 52) == 2753 and pow(65, 2753, 3233) == 588 and pow(588, 17, 3233) == 65

# 4. the modulus in the file, and the patch
data = open(exe, 'rb').read()
assert data.find(vendor.N.to_bytes(128, 'little')) == 0xD8A0 and data[0xD8A0:0xD8A8].hex() == '5de30e0acafc66b7'
out, at = patcher.patch(data)
assert at == 0xD8A0 and len(out) == len(data) and sum(a != b for a, b in zip(out, data)) <= 128
tmp = tempfile.mkdtemp()
crewexe = os.path.join(tmp, 'rsalic64_crew.exe')
open(crewexe, 'wb').write(out)
os.chmod(crewexe, 0o755)
for n in NAMES:
    lic = signer.licence(n)
    assert real(n, lic, crewexe), n
    assert not real(n, lic[:-1] + ('0' if lic[-1] != '0' else '1'), crewexe)
    assert not real(n, keys.sign(n, keys.VENDOR), crewexe), 'after the patch the vendor key is out'
shutil.rmtree(tmp, ignore_errors=True)
assert signer.licence('abc') == keys.sign('abc', keys.CREW)
print('all good: %d names' % len(NAMES))
