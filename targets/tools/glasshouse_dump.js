// frida -f glasshouse64.exe -l glasshouse_dump.js -q -t 3
// Writes the unpacked program, as it sits in memory, to glasshouse_dump.bin (next to where you started frida),
// and the names of its import slots to glasshouse_imports.txt.
// The packer's stub leaves when a debugger is attached. Frida is not a debugger, so the stub does its whole job:
// decrypts the code, loads the DLLs, fills the import slots. We only have to pick the moment after that.
// The program's first line of output goes through puts in ucrtbase.dll, and that DLL is not even loaded when
// the stub starts (the import table is gone). So: watch LoadLibraryA until ucrtbase is there, then hook puts.
const exe = Process.mainModule;
let hooked = false, dumped = false;

function dump() {
  if (dumped) return;
  dumped = true;
  const f = new File('glasshouse_dump.bin', 'wb');
  f.write(exe.base.readByteArray(exe.size));
  f.close();
  // the import table is gone from the file, but the stub filled the slots. Name them while the DLLs are loaded:
  // every 8 bytes of the image that hold the address of some DLL's export are an import slot.
  const names = new Map();
  for (const m of Process.enumerateModules()) {
    if (m.base.equals(exe.base)) continue;
    for (const e of m.enumerateExports()) if (e.type === 'function') names.set(e.address.toString(), m.name + '!' + e.name);
  }
  const lines = [];
  for (let off = 0x1000; off < exe.size; off += 8) {
    const name = names.get(exe.base.add(off).readPointer().toString());
    if (name !== undefined) lines.push(exe.base.add(off).toString(16).toUpperCase() + '  ' + name);
  }
  const t = new File('glasshouse_imports.txt', 'w');
  t.write(lines.join('\n') + '\n');
  t.close();
  console.log('named ' + lines.length + ' import slots in glasshouse_imports.txt');
  console.log('dumped ' + exe.size + ' bytes from ' + exe.base + ' to glasshouse_dump.bin');
}

Interceptor.attach(Process.getModuleByName('kernel32.dll').getExportByName('LoadLibraryA'), {
  onLeave() {
    if (hooked) return;
    const crt = Process.findModuleByName('ucrtbase.dll');
    if (crt === null) return;
    hooked = true;
    Interceptor.attach(crt.getExportByName('puts'), { onEnter: dump });
  }
});
