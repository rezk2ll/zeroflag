# Starter for the mission "Flattened": turn a block trace from x64dbg into a control-flow graph.
#   python flat64_graph_starter.py trace1.txt [trace2.txt ...]
# Each trace file holds the Log lines of one run:   state=6B1F0C3A block=000000014000132F
import re, sys

LINE = re.compile(r'state=([0-9A-Fa-f]+) block=([0-9A-Fa-f]+)')


def read_trace(path):
    """the (state, block address) pairs of one run, in order"""
    out = []
    for line in open(path, errors='replace'):
        m = LINE.search(line)
        if m:
            out.append((int(m.group(1), 16), int(m.group(2), 16)))
    return out


blocks = {}   # state -> block address
edges = {}    # state -> list of the states that came right after it
for path in sys.argv[1:]:
    trace = read_trace(path)
    for state, addr in trace:
        blocks[state] = addr
        edges.setdefault(state, [])
    # TODO: walk over neighbours in the trace (zip(trace, trace[1:])) and
    #       add each next state to edges[state], once.

for state in edges:
    print('%08X  block %X  ->  %s' % (state, blocks[state], ', '.join('%08X' % n for n in edges[state]) or '(end)'))
print('%d blocks, %d edges' % (len(blocks), sum(len(v) for v in edges.values())))
