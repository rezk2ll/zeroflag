# usage: python ghidra_decompile.py program.exe WHAT [WHAT ...]
#   WHAT is an address in hex (140001000), or  str:some text  = every function that uses a string containing that text,
#   or  sig:int wsprintfA(char *out, char *fmt, uint a, uint b)  = give the function of that name this signature first
#   or  c:struct Reg { char name[64]; int n; };   = declare a type in C
#   or  proto:140001290=int CheckSerial(void)     = name the function at that address and set its signature
#   or  data:1400150c4=Reg g_reg                  = put a type and a name on the data at that address
# They are applied in the order given; put the addresses to print last.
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
        elif w.startswith('c:'):
            from ghidra.app.util.cparser.C import CParser
            tx = prog.startTransaction('type')
            dt = CParser(prog.getDataTypeManager(), True, None).parse(w[2:])
            prog.endTransaction(tx, True)
            print('// type declared: %s' % (dt.getName() if dt is not None else w[2:]))
        elif w.startswith('proto:'):
            from ghidra.app.util.parser import FunctionSignatureParser
            from ghidra.app.cmd.function import ApplyFunctionSignatureCmd
            from ghidra.program.model.symbol import SourceType
            at, text = w[6:].split('=', 1)
            f = fm.getFunctionAt(prog.getAddressFactory().getAddress(at))
            sig = FunctionSignatureParser(prog.getDataTypeManager(), None).parse(f.getSignature(), text)
            tx = prog.startTransaction('prototype')
            ok = ApplyFunctionSignatureCmd(f.getEntryPoint(), sig, SourceType.USER_DEFINED).applyTo(prog)
            prog.endTransaction(tx, True)
            print('// %s is now: %s (%s)' % (at, f.getSignature().getPrototypeString(), ok))
        elif w.startswith('data:'):
            from ghidra.util.data import DataTypeParser
            from ghidra.program.model.data import DataUtilities
            from ghidra.program.model.symbol import SourceType
            at, text = w[5:].split('=', 1)
            tname, label = text.rsplit(' ', 1)
            addr = prog.getAddressFactory().getAddress(at)
            dtm = prog.getDataTypeManager()
            dt = DataTypeParser(dtm, dtm, None, DataTypeParser.AllowedDataTypes.ALL).parse(tname)
            tx = prog.startTransaction('data')
            DataUtilities.createData(prog, addr, dt, -1, DataUtilities.ClearDataMode.CLEAR_ALL_CONFLICT_DATA)
            prog.getSymbolTable().createLabel(addr, label, SourceType.USER_DEFINED)
            prog.endTransaction(tx, True)
            print('// %s is now: %s %s (%d bytes)' % (at, dt.getName(), label, dt.getLength()))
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
