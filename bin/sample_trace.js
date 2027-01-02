// frida -f dropper64.exe -l sample_trace.js -q -t 5        (in a VM. Always in a VM.)
// Lets a packed sample unpack itself and tell us three things on the way:
//  1. its imports. The file has none, so its stub must look every function up by name with GetProcAddress
//  2. what it asks Windows for: mutex, environment strings, files
//  3. itself: at the first of those calls the code is decrypted, so that is the moment to copy the image out
const exe = Process.mainModule;
const k32 = Process.getModuleByName('kernel32.dll');
const inExe = (address) => address.compare(exe.base) >= 0 && address.compare(exe.base.add(exe.size)) < 0;
const imports = {};
let dumped = false;

Interceptor.attach(k32.getExportByName('GetProcAddress'), {
  onEnter(args) {
    if (!inExe(this.returnAddress) || args[1].compare(0x10000) < 0) return;      // not ours, or by ordinal
    const dll = Process.findModuleByAddress(args[0]);
    const name = dll === null ? '?' : dll.name.toLowerCase();
    (imports[name] = imports[name] || []).push(args[1].readUtf8String());
  }
});

function report() {
  if (dumped) return;
  dumped = true;
  let total = 0;
  const lines = [];
  for (const dll of Object.keys(imports).sort()) {
    total += imports[dll].length;
    lines.push(dll + ': ' + imports[dll].sort().join(' '));
    console.log('imports  ' + dll + ': ' + imports[dll].length);
  }
  const t = new File('sample_imports.txt', 'w');
  t.write(lines.join('\n') + '\n');
  t.close();
  console.log('imports  ' + total + ' names in sample_imports.txt');
  const f = new File('sample_dump.bin', 'wb');
  f.write(exe.base.readByteArray(exe.size));
  f.close();
  console.log('dumped   ' + exe.size + ' bytes to sample_dump.bin');
}

function watch(name, describe) {
  Interceptor.attach(k32.getExportByName(name), {
    onEnter(args) {
      if (!inExe(this.returnAddress)) return;
      report();
      console.log('call     ' + name + '(' + describe(args) + ')');
    }
  });
}
watch('CreateMutexA', (a) => JSON.stringify(a[2].readUtf8String()));
watch('ExpandEnvironmentStringsA', (a) => JSON.stringify(a[0].readUtf8String()));
watch('CreateFileA', (a) => JSON.stringify(a[0].readUtf8String()) + ', access ' + a[1].toString(16) + ', disposition ' + a[4].toInt32());
watch('ReadFile', (a) => a[2].toInt32() + ' bytes');
