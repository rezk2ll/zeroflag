# usage: python tumbler_angr.py tumbler64.exe NAME
# The same key with angr (pip install angr): nobody writes the rounds down at all.
# angr runs check_key() from the file with symbols in place of the key and collects the formula itself.
import sys, logging
import angr
try: import claripy                    # angr 9: its own package
except ImportError: from angr import claripy   # angr 10 carries it inside (this ran on 10.0.6)
logging.getLogger('angr').setLevel(logging.ERROR); logging.getLogger('cle').setLevel(logging.ERROR)

NAME_HASH, CHECK_KEY, CHECK_KEY_RET = 0x140001000, 0x140001050, 0x1400010E2      # found in Ghidra

exe, name = sys.argv[1], sys.argv[2]
proj = angr.Project(exe, auto_load_libs=False)

# name_hash() has no unknowns: let angr simply run it, concretely
h = proj.factory.callable(NAME_HASH)(name.encode() + b'\0')
h = h.concrete_value & 0xFFFFFFFF

# check_key(h, x, y): Windows passes the first three arguments in rcx, rdx, r8
x, y = claripy.BVS('x', 32), claripy.BVS('y', 32)
state = proj.factory.call_state(CHECK_KEY, h, x, y)
sim = proj.factory.simulation_manager(state)
sim.explore(find=CHECK_KEY_RET)
print('paths that reached the ret:', len(sim.found))
end = sim.found[0]
end.solver.add(end.regs.eax == 1)                         # "the function said yes"
print('%08X-%08X' % (end.solver.eval(x), end.solver.eval(y)))
