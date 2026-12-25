// lockbox_force.js - Frida 17. The lazy way: make every check say yes. Opens nothing; see what it prints.
//   frida -f lockbox64.exe -l lockbox_force.js -- 00000
const k32 = Process.getModuleByName('kernel32.dll');
const exe = Process.mainModule;

Interceptor.attach(k32.getExportByName('GetLocalTime'), {
  onEnter(args) { this.st = args[0]; },
  onLeave() { this.st.writeU16(2024); }                        // wYear is the first field
});

Interceptor.attach(k32.getExportByName('lstrcmpiA'), {
  onLeave(result) { result.replace(0); }                       // "the names are equal"
});

Interceptor.attach(exe.base.add(0x1000), {                     // check_pin, at 140001000
  onLeave(result) { result.replace(1); }                       // "the PIN is right"
});
