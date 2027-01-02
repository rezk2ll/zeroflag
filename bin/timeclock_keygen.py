# usage: python timeclock_keygen.py "Your Name" MACHINEID
# TimeClock 64 keygen, ported line by line from Ghidra's C. The machine ID is the 8 hex digits in the registration box.
import sys

K = 0x3E9                                            # the "TC" row of the product table
ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

def name_part(name):
    total = 0
    for c in name.upper().encode():
        if c != 0x20:
            total = (total + c * K - 1) & 0xFFFFFFFF  # the program counts in 32 bits
    return total

def id_part(machine_id):
    groups = []
    for g in range(5):
        x = g * 0x101 + 0x1505
        for c in machine_id.upper().encode():
            x = (c ^ x * 0x21) & 0xFFFFFFFF
        groups.append(''.join(ALPHABET[x >> shift & 0x1F] for shift in (0, 5, 10, 15, 20)))
    return '-'.join(groups)

def serial(name, machine_id):
    return '%u-TC-%s' % (name_part(name), id_part(machine_id))

if __name__ == '__main__':
    print(serial(sys.argv[1], sys.argv[2]))
