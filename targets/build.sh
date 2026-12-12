#!/bin/sh
# Build the 64-bit practice programs. ASLR is off so addresses match the lesson guides.
cd "$(dirname "$0")"
# zig 0.17 is the compiler: set ZIG to its folder, or have zig on PATH
ZIG="${ZIG:-$(dirname "$(command -v zig)")}"
export PATH="$ZIG:$PATH"
for p in linkguard64 reverseme64 registerme64 phonebook64 trial64 diskdoctor64 billkeeper64 typewriter64 puzzle64 planner64 cleaner64 menustudio64 nags64 keygenme64 smc64 unpackme64 regclean64 guardian64 loader64 mailbackup64 notekeeper64 rankspy64 newscaster64 photocopy64 imagesqueeze64 gameboost64 spyguard64 remind64 buttonsmith64 weekplanner64 timeclock64 worldclock64; do
  zig cc -target x86_64-windows-gnu -O1 -s -Wl,--subsystem,windows \
    -o "bin/$p.exe" "src/$p.c" $(test -f "src/$p.rc" && echo "src/$p.rc") -luser32 -lkernel32 -lgdi32 -lws2_32 -lcomdlg32 || exit 1
done
# mission "Break a VM": a console program; vm_asm.py writes its bytecode first
python -I vm_asm.py || exit 1
zig cc -target x86_64-windows-gnu -O1 -s -o bin/vmcrack64.exe src/vmcrack64.c || exit 1
# mission "Break a better VM": threaded dispatch and encrypted bytecode; vm2_asm.py writes the bytecode
python -I vm2_asm.py || exit 1
zig cc -target x86_64-windows-gnu -O1 -s -o bin/vmlock64.exe src/vmlock64.c || exit 1
zig cc -target x86_64-windows-gnu -O1 -s -o bin/mbacheck64.exe src/mbacheck64.c || exit 1
zig cc -target x86_64-windows-gnu -O1 -s -o bin/opaque64.exe src/opaque64.c || exit 1
zig cc -target x86_64-windows-gnu -O1 -s -o bin/flat64.exe src/flat64.c || exit 1
python -I rsa_keys.py > /dev/null   # writes src/rsalic64_key.h (the vendor modulus)
zig cc -target x86_64-windows-gnu -O1 -s -o bin/rsalic64.exe src/rsalic64.c || exit 1
zig cc -target x86_64-windows-gnu -O1 -s -o bin/guard64.exe src/guard64.c || exit 1
python -I anchor_gen.py > /dev/null   # writes src/anchor64_code.h, bin/blinknote.lic, bin/kestrel_box.txt
zig cc -target x86_64-windows-gnu -O1 -s -o bin/anchor64.exe src/anchor64.c || exit 1
zig cc -target x86_64-windows-gnu -O1 -s -o bin/fpdump64.exe src/fpdump64.c || exit 1
python -I wb_gen.py > /dev/null       # writes src/wbaes64_tables.h (the white-box tables)
zig cc -target x86_64-windows-gnu -O1 -s -o bin/wbaes64.exe src/wbaes64.c || exit 1
python -I trig_gen.py > /dev/null     # writes src/trigger64_trigs.h, bin/workload.txt, bin/short.txt
zig cc -target x86_64-windows-gnu -O1 -s -o bin/trigger64.exe src/trigger64.c || exit 1
zig cc -target x86_64-windows-gnu -O1 -s -o bin/vmhost64.exe src/vmhost64.c || exit 1
zig cc -target x86_64-windows-gnu -O1 -s -o bin/antidebug64.exe src/antidebug64.c -lntdll || exit 1   # mission "Debugger detected": a console program
python -I ghost_gen.py > /dev/null     # writes src/ghost64_data.h (API hashes, encrypted strings)
zig cc -target x86_64-windows-gnu -O1 -s -nostdlib -fno-builtin -Wl,-e,start -o bin/ghost64.exe src/ghost64.c || exit 1   # no runtime, no imports
zig cc -target x86_64-windows-gnu -O1 -s -o bin/nano64.exe src/nano64.c || exit 1
zig cc -target x86_64-windows-gnu -O1 -s -fno-unroll-loops -fno-vectorize -fno-slp-vectorize -o bin/selfmod64.exe src/selfmod64.c || exit 1   # small loops, readable in a listing
python -I whisper_gen.py > /dev/null    # writes src/whisper64_data.h (22 encrypted strings)
zig cc -target x86_64-windows-gnu -O1 -s -fno-unroll-loops -fno-vectorize -fno-slp-vectorize -o bin/whisper64.exe src/whisper64.c || exit 1   # mission "Script the tools": a console program
python -I lockbox_gen.py > /dev/null    # writes src/lockbox64_data.h (scrambled machine name, PIN hash, vault)
zig cc -target x86_64-windows-gnu -O1 -s -fno-unroll-loops -fno-vectorize -fno-slp-vectorize -o bin/lockbox64.exe src/lockbox64.c || exit 1   # mission "Hook it live": a console program
zig cc -target x86_64-windows-gnu -O1 -s -fno-unroll-loops -fno-vectorize -fno-slp-vectorize -o bin/relay64.exe src/relay64.c || exit 1   # mission "Emulate the hard part": a console program
zig cc -target x86_64-windows-gnu -O1 -s -fno-unroll-loops -fno-vectorize -fno-slp-vectorize -o bin/tumbler64.exe src/tumbler64.c || exit 1   # mission "Let the solver do it": a console program
python -I maze_gen.py > /dev/null    # writes src/maze64_data.h (61 noise handlers, their order, the code table)
zig cc -target x86_64-windows-gnu -O1 -s -fno-unroll-loops -fno-vectorize -fno-slp-vectorize -o bin/maze64.exe src/maze64.c || exit 1   # mission "Follow the data": a console program
zig cc -target x86_64-windows-gnu -O1 -s -fno-unroll-loops -fno-vectorize -fno-slp-vectorize -o bin/courier64.exe src/courier64.c || exit 1   # mission "Go back in time": a console program (note in src/courier64_note.h)
zig cc -target x86_64-windows-gnu -O1 -s -fno-unroll-loops -fno-vectorize -fno-slp-vectorize -o bin/notes64_v10.exe src/notes64.c -lbcrypt || exit 1                # mission "What did they fix?": the build with the bug
zig cc -target x86_64-windows-gnu -O1 -s -fno-unroll-loops -fno-vectorize -fno-slp-vectorize -DNOTES_FIXED -o bin/notes64_v11.exe src/notes64.c -lbcrypt || exit 1   # and the build with the fix (bin/welcome.bnote is the sample file)
zig cc -target x86_64-windows-gnu -O1 -s -fno-unroll-loops -fno-vectorize -fno-slp-vectorize -o bin/greets64.exe src/greets64.c || exit 1   # mission "Write the protector": the naked target
python -I dropper_gen.py > /dev/null && zig cc -target x86_64-windows-gnu -O1 -s -fno-unroll-loops -fno-vectorize -fno-slp-vectorize -Wl,--subsystem,windows -o bin/dropper64.exe src/dropper64.c || exit 1   # mission "Sample from the wild"
zig cc -target x86_64-windows-gnu -O1 -s -fno-unroll-loops -fno-vectorize -fno-slp-vectorize -o bin/sprite64.exe src/sprite64.c || exit 1   # mission "Find the bug" (bin/hero.bspr is its sample file)
python -I glass_gen.py > /dev/null || exit 1   # capstone "Operation Glasshouse": bytecode, triggers, bin/glasshouse.lic, bin/press_box.txt
zig cc -target x86_64-windows-gnu -O1 -s -o bin/glasshouse64.exe src/glasshouse64.c || exit 1
# mission "Ring 0 is watching": a kernel driver (zig ships the DDK headers and ntoskrnl.def) and its two user programs.
# -shared is needed: linked as a plain executable, Windows refuses to start the driver (error 487).
ZW="$(cygpath -m "$(dirname "$(which zig)")")/lib/libc/include/any-windows-any"
zig cc -target x86_64-windows-gnu -O1 -s -nostdlib -shared -isystem "$ZW" -isystem "$ZW/ddk" -Wl,--subsystem,native -Wl,-e,DriverEntry -o bin/ringwatch.sys src/ringwatch.c -lntoskrnl || exit 1
rm -f bin/ringwatch.lib
python -I drv_fix.py bin/ringwatch.sys      # checksum and header flags. Unsigned here: public/bin/ringwatch.sys is this file,
                                            # test-signed in the lab VM with a throwaway certificate (Set-AuthenticodeSignature).
zig cc -target x86_64-windows-gnu -O1 -s -o bin/ring64.exe src/ring64.c || exit 1
zig cc -target x86_64-windows-gnu -O1 -s -o bin/peek64.exe src/peek64.c -lntdll || exit 1
# lesson 38: a DLL of our own (no C runtime: its entry point is our code; fixed base 0x10000000)
# and the program that imports from it
zig cc -target x86_64-windows-gnu -O1 -s -shared -nostdlib -isystem "$ZIG/lib/libc/include/any-windows-any" -fno-builtin   -mno-stack-arg-probe -fno-stack-protector -e DllEntry -Wl,--image-base=0x10000000   -o bin/lena38.dll src/lena38dll.c src/lena38dll.def -luser32 -lkernel32 -lntdll || exit 1
zig cc -target x86_64-windows-gnu -O1 -s -Wl,--subsystem,windows -o bin/starfield64.exe src/starfield64.c bin/lena38dll.lib   -luser32 -lkernel32 -lgdi32 || exit 1
# lesson 39: the registration DLL (Blowfish, no C runtime) and the program that uses it
zig cc -target x86_64-windows-gnu -O1 -s -shared -nostdlib -isystem "$ZIG/lib/libc/include/any-windows-any" -fno-builtin -mno-stack-arg-probe -fno-stack-protector -e DllEntry -Wl,--image-base=0x10000000 -o bin/reg64.dll src/reg64dll.c -luser32 -lkernel32 || exit 1
zig cc -target x86_64-windows-gnu -O1 -s -Wl,--subsystem,windows -o bin/vconv64.exe src/vconv64.c bin/reg64dll.lib -luser32 -lkernel32 -lgdi32 || exit 1
# lesson 40: C plus hand-written, byte-coded assembly; the entry point is the assembly's trap
zig cc -target x86_64-windows-gnu -O1 -s -Wl,--subsystem,windows -Wl,--entry=hm_start -o bin/hideme64.exe src/hideme64.c src/hideme64_guard.S -luser32 -lkernel32 || exit 1
# lessons 21-23: one program, protected three ways
for t in "importme64:ImportMe 64" "redirectme64:RedirectMe 64" "stolenme64:StolenMe 64"; do
  zig cc -target x86_64-windows-gnu -O1 -s -Wl,--subsystem,windows     -o "bin/${t%%:*}.exe" src/protectme64.c "-DTITLE=\"${t#*:}\"" -luser32 -lkernel32 || exit 1
done
# the protector's stub (lessons 21-25): position-independent, no CRT, no imports
(cd src/stub && zig cc -target x86_64-windows-gnu -O2 -nostdlib -fno-builtin -fno-jump-tables   -fno-stack-protector -fno-asynchronous-unwind-tables -mno-stack-arg-probe -e stub_entry   -Wl,--subsystem,windows -o stub.exe lena_stub.c && rm -f stub.pdb stub.lib) || exit 1
# stub2: the same stub plus API-table redirection (lesson 27)
(cd src/stub && zig cc -target x86_64-windows-gnu -O2 -nostdlib -fno-builtin -fno-jump-tables -fno-stack-protector -fno-asynchronous-unwind-tables -mno-stack-arg-probe -e stub_entry -Wl,--subsystem,windows -DLENA_TABLE -o stub2.exe lena_stub.c && rm -f stub2.pdb stub2.lib) || exit 1
# stub3: the same stub plus its own CRC check of the code (lesson 34)
(cd src/stub && zig cc -target x86_64-windows-gnu -O2 -nostdlib -fno-builtin -fno-jump-tables -fno-stack-protector -fno-asynchronous-unwind-tables -mno-stack-arg-probe -fno-vectorize -fno-slp-vectorize -e stub_entry -Wl,--subsystem,windows -DLENA_CRC -o stub3.exe lena_stub.c && rm -f stub3.pdb stub3.lib) || exit 1
# stub4: the C part of lena_poly.py's polymorphic stub (lesson 35)
(cd src/stub && zig cc -target x86_64-windows-gnu -O2 -nostdlib -fno-builtin -fno-jump-tables -fno-stack-protector -fno-asynchronous-unwind-tables -mno-stack-arg-probe -fno-vectorize -fno-slp-vectorize -e stub_main -Wl,--subsystem,windows -o stub4.exe poly_stub.c && rm -f stub4.pdb stub4.lib) || exit 1
# stub5: the same stub, hiding its thread from the debugger and restoring the TLS callbacks (lesson 38)
(cd src/stub && zig cc -target x86_64-windows-gnu -O2 -nostdlib -fno-builtin -fno-jump-tables -fno-stack-protector -fno-asynchronous-unwind-tables -mno-stack-arg-probe -fno-vectorize -fno-slp-vectorize -e stub_entry -Wl,--subsystem,windows -DLENA_HIDE -o stub5.exe lena_stub.c && rm -f stub5.pdb stub5.lib) || exit 1
# lesson 32's packer: a hand-written stub, assembled once
(cd src/stub && zig cc -target x86_64-windows-gnu -c compact_stub.S -o compact_stub.o) || exit 1
# ...and its DLL mode (lesson 39)
(cd src/stub && zig cc -target x86_64-windows-gnu -c -DLENA_DLL compact_stub.S -o compact_dll.o) || exit 1
# lesson 37's protector: a hand-written stub too
(cd src/stub && zig cc -target x86_64-windows-gnu -c shield_stub.S -o shield_stub.o) || exit 1
rm -f bin/*.pdb bin/*.lib
python -I noaslr.py bin/*.exe bin/lena38.dll bin/reg64.dll
python -I smc_pack.py bin/smc64.exe
python -I lena_pack.py bin/unpackme64.exe
python -I lena_protect.py bin/importme64.exe imports
python -I lena_protect.py bin/redirectme64.exe imports redirect
python -I lena_protect.py bin/stolenme64.exe imports steal
python -I lena_protect.py bin/regclean64.exe imports
python -I lena_protect.py bin/guardian64.exe imports redirect antidebug
python -I rchk_pack.py bin/mailbackup64.exe
python -I lena_protect.py bin/mailbackup64.exe imports
python -I lena_protect.py bin/notekeeper64.exe imports table
python -I lena_protect.py bin/rankspy64.exe imports
python -I lena_protect.py bin/newscaster64.exe imports
python -I lena_protect.py bin/photocopy64.exe imports
python -I lena_protect.py bin/imagesqueeze64.exe imports
python -I lena_protect.py bin/remind64.exe imports crc
python -I lena_poly.py bin/buttonsmith64.exe 35
python -I seal.py bin/gameboost64.exe
python -I lena_compact.py bin/gameboost64.exe
python -I lena_shield.py bin/worldclock64.exe      # lesson 37: the protector inside...
python -I lena_compact.py bin/worldclock64.exe     # ...and the compressor outside
python -I lena_protect.py bin/starfield64.exe imports hide   # lesson 38: imports + a hidden thread...
python -I lena_header.py bin/starfield64.exe                 # ...and the entry point in the header
python -I lena_protect.py bin/vconv64.exe imports steal crc   # lesson 39: our "ASProtect"...
python -I lena_compact.py bin/reg64.dll                       # ...and our "PECompact" on the DLL
python -I hm_seal.py bin/hideme64.exe                         # lesson 40: .text writable, checksum balanced
python -I seal_guard64.py bin/guard64.exe   # after noaslr: fills the guard table (mission "Guards guarding guards")
python -I seal_anchor64.py bin/anchor64.exe # same for the mission "Denuvo-style: bound to the machine"
python -I seal_glass64.py bin/glasshouse64.exe && cp bin/glasshouse64.exe bin/glasshouse64_plain.exe   # the capstone: guards sealed, a copy kept for the proof...
python -I lena_protect.py bin/glasshouse64.exe imports antidebug                                     # ...then packed
cp bin/dropper64.exe bin/dropper64_plain.exe && python -I lena_protect.py bin/dropper64.exe imports   # the sample of "Sample from the wild": a copy for the proof, then packed
python -I seal_nano64.py bin/nano64.exe     # encrypts the nanomite table (mission "Nanomites")
python -I seal_selfmod64.py bin/selfmod64.exe   # encrypts .blink with the checksum of .stub (mission "Code that changes itself")
python -I crc_seal.py bin/spyguard64.exe   # last: any later change to the file breaks its seal (lesson 33)
ls -l bin
# .NET practice programs (lessons 09-10), built with the C# compiler that ships with Windows
CSC=/c/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe
for p in voicemail64 crackme64net; do
  "$CSC" -nologo -target:winexe -platform:x64 -optimize+ "-out:bin\\$p.exe" "src\\$p.cs" \
    -r:System.Windows.Forms.dll -r:System.Drawing.dll || exit 1
done
