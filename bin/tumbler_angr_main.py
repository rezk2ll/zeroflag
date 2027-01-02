# usage: python tumbler_angr_main.py tumbler64.exe NAME [SECONDS]
# The lazy way: start angr at main() with 17 unknown key characters and ask for the "Key accepted" branch.
# Here to show what happens. tumbler_angr.py is the one that works.
import sys, time, logging
import angr
try: import claripy
except ImportError: from angr import claripy
logging.getLogger('angr').setLevel(logging.ERROR); logging.getLogger('cle').setLevel(logging.ERROR)

MAIN, ACCEPTED, BAD_FORMAT, INVALID = 0x1400010F0, 0x1400011B1, 0x140001176, 0x1400011C4

exe, name = sys.argv[1], sys.argv[2]
limit = int(sys.argv[3]) if len(sys.argv) > 3 else 120
proj = angr.Project(exe, auto_load_libs=False)
key = claripy.BVS('key', 17 * 8)
state = proj.factory.call_state(MAIN, 3, 0x7000000, add_options={angr.options.ZERO_FILL_UNCONSTRAINED_MEMORY, angr.options.ZERO_FILL_UNCONSTRAINED_REGISTERS})
state.memory.store(0x7000000, claripy.BVV(0x7000100, 64), endness='Iend_LE')          # argv[0], [1], [2]
state.memory.store(0x7000008, claripy.BVV(0x7000200, 64), endness='Iend_LE')
state.memory.store(0x7000010, claripy.BVV(0x7000300, 64), endness='Iend_LE')
state.memory.store(0x7000100, b'tumbler64.exe\0')
state.memory.store(0x7000200, name.encode() + b'\0')
state.memory.store(0x7000300, key); state.memory.store(0x7000300 + 17, b'\0')
sim = proj.factory.simulation_manager(state); sim.stashes['found'] = []; sim.stashes['avoid'] = []
start = time.time()
while sim.active and not sim.found and time.time() - start < limit:
    sim.explore(find=ACCEPTED, avoid=[BAD_FORMAT, INVALID], n=20)
    print('%4d s: %d paths alive, %d given up' % (time.time() - start, len(sim.active), len(sim.avoid)), flush=True)
if sim.found:
    print('key:', sim.found[0].solver.eval(key, cast_to=bytes).decode())
else:
    print('no key after %d s' % (time.time() - start))
