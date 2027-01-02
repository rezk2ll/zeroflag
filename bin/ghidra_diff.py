# usage: python ghidra_diff.py OLD.exe NEW.exe      (pip install pyghidra, GHIDRA_INSTALL_DIR set)
# Which functions did a patch change? Ghidra analyses both files, every function is reduced to a fingerprint that
# ignores addresses, equal fingerprints are paired off, and what is left over is shown side by side.
import difflib, hashlib, os, sys
import pyghidra
pyghidra.start()
from ghidra.app.decompiler import DecompInterface
from ghidra.util.task import ConsoleTaskMonitor

def shape(ins):
    """one instruction without its addresses: the mnemonic, and for each operand either its text or just 'ADDR'"""
    parts = [ins.getMnemonicString()]
    for i in range(ins.getNumOperands()):
        parts.append('ADDR' if len(ins.getOperandReferences(i)) else ins.getDefaultOperandRepresentation(i))
    return ' '.join(parts)

def load(path, keep):
    """every function of the file: its fingerprint, its address-free listing, its pseudo-code"""
    ctx = pyghidra.open_program(path); flat = ctx.__enter__(); keep.append(ctx)
    prog = flat.getCurrentProgram(); dec = DecompInterface(); dec.openProgram(prog)
    out = []
    for f in prog.getFunctionManager().getFunctions(True):
        if f.isThunk() or f.isExternal(): continue
        lines = [shape(i) for i in prog.getListing().getInstructions(f.getBody(), True)]
        def c(f=f):
            r = dec.decompileFunction(f, 60, ConsoleTaskMonitor())
            return r.getDecompiledFunction().getC().replace('\r', '').strip().split('\n') if r.decompileCompleted() else []
        out.append({'at': f.getEntryPoint().getOffset(), 'lines': lines, 'print': hashlib.sha1('\n'.join(lines).encode()).hexdigest(), 'c': c})
    return out

keep = []
old, new = load(sys.argv[1], keep), load(sys.argv[2], keep)

# 1. pair off equal fingerprints, in address order (the same fingerprint can occur several times)
waiting = {}
for f in new: waiting.setdefault(f['print'], []).append(f)
same, left_old = 0, []
for f in old:
    if waiting.get(f['print']): waiting[f['print']].pop(0)['paired'] = True; same += 1
    else: left_old.append(f)
left_new = [f for f in new if not f.get('paired')]
moved = sum(1 for a, b in zip(sorted(x['at'] for x in old), sorted(x['at'] for x in new)) if a != b)
print('%d functions in the old file, %d in the new one' % (len(old), len(new)))
print('%d have the same fingerprint in both' % same)
print('%d functions start at another address in the new file' % moved)
print('%d left over in the old file, %d in the new one' % (len(left_old), len(left_new)))

# 2. what is left over: pair by likeness of the listings
for f in left_old:
    best = max(left_new, key=lambda g: difflib.SequenceMatcher(None, f['lines'], g['lines']).ratio(), default=None)
    if best is None: print('\nonly in the old file: %X' % f['at']); continue
    left_new.remove(best)
    ratio = difflib.SequenceMatcher(None, f['lines'], best['lines']).ratio()
    print('\n==== changed: %X (old)  ->  %X (new)   %d%% alike, %d -> %d instructions' % (f['at'], best['at'], round(ratio * 100), len(f['lines']), len(best['lines'])))
    print('-- instructions')
    for l in difflib.unified_diff(f['lines'], best['lines'], 'old', 'new', lineterm='', n=2): print(l)
    print('-- pseudo-code')
    name = lambda c, at: [l.replace('FUN_%08x' % at, 'FUN') for l in c]
    for l in difflib.unified_diff(name(f['c'](), f['at']), name(best['c'](), best['at']), 'old', 'new', lineterm='', n=2): print(l)
for g in left_new: print('\nonly in the new file: %X' % g['at'])
sys.stdout.flush(); os._exit(0)          # both programs are still open in Ghidra: leave without the long goodbye
