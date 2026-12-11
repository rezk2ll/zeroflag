# ringwatch.sys (mission "Ring 0 is watching"): header fields a driver needs and the linker does not set.
# (The driver must be linked with -shared: as a plain executable Windows refuses to start it, error 487.)
#   - DllCharacteristics bit 80h, FORCE_INTEGRITY: without it ObRegisterCallbacks answers ACCESS_DENIED
#   - a correct PE checksum: the kernel refuses a driver whose checksum is wrong
#   python drv_fix.py bin/ringwatch.sys
import sys
import pefile

p = sys.argv[1]
pe = pefile.PE(p)
pe.OPTIONAL_HEADER.DllCharacteristics |= 0x80
pe.FILE_HEADER.Characteristics &= ~0x2000        # linked with -shared so that it loads; a driver is not a DLL
pe.OPTIONAL_HEADER.CheckSum = pe.generate_checksum()
data = pe.write()
pe.close()
open(p, 'wb').write(data)
pe = pefile.PE(p)
print('%s: subsystem %d, characteristics %04X, DllCharacteristics %04X, checksum %08X (%s), imports %s' % (
    p, pe.OPTIONAL_HEADER.Subsystem, pe.FILE_HEADER.Characteristics, pe.OPTIONAL_HEADER.DllCharacteristics, pe.OPTIONAL_HEADER.CheckSum,
    'ok' if pe.verify_checksum() else 'BAD', [d.dll.decode() for d in pe.DIRECTORY_ENTRY_IMPORT]))
print('entry %X, relocations %s, sections %s' % (pe.OPTIONAL_HEADER.ImageBase + pe.OPTIONAL_HEADER.AddressOfEntryPoint,
      hasattr(pe, 'DIRECTORY_ENTRY_BASERELOC'), [s.Name.strip(b'\0').decode() for s in pe.sections]))
