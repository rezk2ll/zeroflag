// lockbox_pin.js - Frida 17. Use the program's own PIN check as an oracle: call it with every PIN there is.
//   frida -f lockbox64.exe -l lockbox_pin.js
const checkPin = new NativeFunction(Process.mainModule.base.add(0x1000), 'int', ['pointer']);
const text = Memory.alloc(8);
const started = Date.now();

for (let n = 0; n < 100000; n++) {
  const pin = String(n).padStart(5, '0');
  text.writeAnsiString(pin);
  if (checkPin(text) === 1) {
    console.log('PIN', pin, 'after', n + 1, 'calls,', Date.now() - started, 'ms');
    break;
  }
}
