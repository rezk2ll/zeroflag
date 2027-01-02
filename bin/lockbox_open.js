// lockbox_open.js - Frida 17. Make Lockbox 64 see the year and the machine it wants. No byte of the file changes.
//   frida -f lockbox64.exe -l lockbox_open.js -- 58213
const k32 = Process.getModuleByName('kernel32.dll');

Interceptor.attach(k32.getExportByName('GetLocalTime'), {
  onEnter(args) { this.st = args[0]; },
  onLeave() { this.st.writeU16(2024); }
});

Interceptor.attach(k32.getExportByName('GetComputerNameA'), {
  onEnter(args) { this.buf = args[0]; this.size = args[1]; },
  onLeave() {
    this.buf.writeAnsiString('BLINK-QA-07');                   // the name lstrcmpiA was given to compare with
    this.size.writeU32(11);                                    // and its length, as the real call reports it
  }
});
