// frida -f maze64.exe -l maze_count.js -q -t 3 -- CODE
// Counts how many basic blocks of the program itself run between "the code was copied" and "the verdict is printed".
// Frida's Stalker rewrites the code of a thread as it runs, so every block can be given an extra call: our counter.
const exe = Process.mainModule;
const first = exe.base, last = exe.base.add(exe.size);
let blocks = 0, following = false;

// run everything that is not the program at full speed, unwatched
for (const m of Process.enumerateModules()) if (!m.base.equals(exe.base)) Stalker.exclude(m);

Interceptor.attach(Process.getModuleByName('kernel32.dll').getExportByName('lstrcpynA'), {
  onEnter() {                                   // main copies the code: start watching this thread
    if (following) return;
    following = true;
    Stalker.follow(this.threadId, {
      transform(iterator) {                     // called once for each new block, before it first runs
        let ins = iterator.next();
        if (ins.address.compare(first) >= 0 && ins.address.compare(last) < 0)
          iterator.putCallout(() => { blocks++; });
        while (ins !== null) { iterator.keep(); ins = iterator.next(); }
      }
    });
  }
});

Interceptor.attach(Process.getModuleByName('ucrtbase.dll').getExportByName('puts'), {
  onEnter() {                                   // the verdict is about to be printed: stop and report
    if (!following) return;
    Stalker.unfollow(this.threadId);
    console.log('blocks ' + blocks);
  }
});
