# Targets

Source of every practice program in the Vault, and of the packers and protectors that wrap some of them.
All of it was written for the academy.

- `src/` the programs (C, a little assembly, two C# ones)
- `lena_*.py`, `*_pack.py`, `*seal.py` our own packers, protectors and sealers
- `tools/` helper scripts that some missions hand to the student
- `build.sh` builds everything into `targets/bin/` (needs zig 0.17 and Python 3 with `pefile`)

After a rebuild, copy `targets/bin/*` to `public/bin/` and run `npm run vault` to refresh the manifest.
Mission texts quote addresses from these exact builds, so rebuild only when you are ready to re-check the missions (`npm test`).

Reading the source of a target before solving its mission is allowed. It is also a spoiler.
