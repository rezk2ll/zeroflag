# ghost64.exe (mission "No imports, no strings"): turn the hashes back into names.
# A hash cannot be reversed, but the list of candidates is short: every name ntdll exports.
#   python ghost64_names.py
import os
import pefile

WANTED = [0x73F5CB9F, 0x536E8037, 0x37E8391F, 0x746DB96D, 0x198F8779]     # the constants passed in EDX


def api_hash(name):
    # TODO: the hash, as you read it at 14000142A: start value, what happens per letter
    h = 0
    return h


ntdll = pefile.PE(os.path.join(os.environ['WINDIR'], 'System32', 'ntdll.dll'), fast_load=True)
ntdll.parse_data_directories([pefile.DIRECTORY_ENTRY['IMAGE_DIRECTORY_ENTRY_EXPORT']])
table = {}
for e in ntdll.DIRECTORY_ENTRY_EXPORT.symbols:
    if e.name:
        table.setdefault(api_hash(e.name.decode()), []).append(e.name.decode())
print('%d names hashed' % sum(len(v) for v in table.values()))
for h in WANTED:
    print('%08X  %s' % (h, ', '.join(table.get(h, ['?']))))
