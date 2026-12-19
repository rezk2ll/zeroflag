// lockbox_look.js - Frida 17. Watch what Lockbox 64 asks Windows, change nothing.
//   frida -f lockbox64.exe -l lockbox_look.js -- 00000
const k32 = Process.getModuleByName('kernel32.dll');

Interceptor.attach(k32.getExportByName('IsDebuggerPresent'), {
  onLeave(result) { console.log('IsDebuggerPresent ->', result.toInt32()); }
});

Interceptor.attach(k32.getExportByName('GetLocalTime'), {
  onEnter(args) { this.st = args[0]; },                       // SYSTEMTIME *: only filled when the call returns
  onLeave() { console.log('GetLocalTime -> year', this.st.readU16(), 'month', this.st.add(2).readU16(), 'day', this.st.add(6).readU16()); }
});

Interceptor.attach(k32.getExportByName('GetComputerNameA'), {
  onEnter(args) { this.buf = args[0]; },
  onLeave() { console.log('GetComputerNameA -> a name of', this.buf.readAnsiString().length, 'characters'); }
});

Interceptor.attach(k32.getExportByName('lstrcmpiA'), {
  onEnter(args) { console.log('lstrcmpiA( this machine ,', JSON.stringify(args[1].readAnsiString()), ')'); },
  onLeave(result) { console.log('lstrcmpiA ->', result.toInt32()); }
});
