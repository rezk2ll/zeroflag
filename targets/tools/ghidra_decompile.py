# usage: python ghidra_decompile.py program.exe WHAT [WHAT ...]
#   WHAT is an address in hex (140001000), or  str:some text  = every function that uses a string containing that text,
#   or  sig:int wsprintfA(char *out, char *fmt, uint a, uint b)  = give the function of that name this signature first
# Ghidra without the window: imports the program, runs auto-analysis and prints the decompiler's C.
# Needs Ghidra and "pip install pyghidra"; set GHIDRA_INSTALL_DIR to Ghidra's folder.
import sys, tempfile
import pyghidra

exe, what = sys.argv[1], sys.argv[2:]
pyghidra.start()
from ghidra.app.decompiler import DecompInterface
from ghidra.util.task import ConsoleTaskMonitor

with pyghidra.open_program(exe, project_location=tempfile.mkdtemp(), analyze=True) as flat:
    prog = flat.getCurrentProgram()
    fm, listing, refs = prog.getFunctionManager(), prog.getListing(), prog.getReferenceManager()
    funcs = []
    for w in what:
        if w.startswith('sig:'):
            from ghidra.app.util.parser import FunctionSignatureParser
            from ghidra.app.cmd.function import ApplyFunctionSignatureCmd
            from ghidra.program.model.symbol import SourceType
            sig = FunctionSignatureParser(prog.getDataTypeManager(), None).parse(None, w[4:])
            tx = prog.startTransaction('signature')
            for f in list(fm.getExternalFunctions()) + list(fm.getFunctions(True)):
                if f.getName() == sig.getName():
                    ok = ApplyFunctionSignatureCmd(f.getEntryPoint(), sig, SourceType.USER_DEFINED).applyTo(prog)
                    print('// signature of %s at %s set: %s' % (f.getName(), f.getEntryPoint(), ok))
            prog.endTransaction(tx, True)
        elif w.startswith('str:'):
            for d in listing.getDefinedData(True):
                if d.hasStringValue() and w[4:] in str(d.getValue()):
                    for r in refs.getReferencesTo(d.getAddress()):
                        f = fm.getFunctionContaining(r.getFromAddress())
                        print('// "%s" at %s is used at %s' % (d.getValue(), d.getAddress(), r.getFromAddress()))
                        if f is not None and f not in funcs: funcs.append(f)
        else:
            f = fm.getFunctionContaining(prog.getAddressFactory().getAddress(w))
            if f is None: print('// no function at ' + w)
            elif f not in funcs: funcs.append(f)
    dec = DecompInterface(); dec.openProgram(prog)
    for f in funcs:
        res = dec.decompileFunction(f, 120, ConsoleTaskMonitor())
        print('// ---- %s at %s' % (f.getName(), f.getEntryPoint()))
        print(res.getDecompiledFunction().getC())
