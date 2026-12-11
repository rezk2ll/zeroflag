# Solution for the mission "Flattened": turn block traces from x64dbg into the real control-flow graph.
#   python flat64_graph.py trace1.txt [trace2.txt ...]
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


def graph(traces):
    """blocks: state -> block address.  edges: state -> the states seen right after it, in order of first sight"""
    blocks, edges = {}, {}
    for trace in traces:
        for state, addr in trace:
            blocks[state] = addr
            edges.setdefault(state, [])
        for (state, _), (nxt, _) in zip(trace, trace[1:]):
            if nxt not in edges[state]:
                edges[state].append(nxt)
    return blocks, edges


def show(blocks, edges):
    lines = []
    for state in edges:                                   # dicts keep the order of first sight
        nxt = ', '.join('%08X' % n for n in edges[state]) or '(end)'
        lines.append('%08X  block %X  ->  %s' % (state, blocks[state], nxt))
    return lines


if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit('usage: python flat64_graph.py trace1.txt [trace2.txt ...]')
    blocks, edges = graph([read_trace(p) for p in sys.argv[1:]])
    print('\n'.join(show(blocks, edges)))
    print('%d blocks, %d edges' % (len(blocks), sum(len(v) for v in edges.values())))
