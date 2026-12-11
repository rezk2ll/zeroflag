#!/bin/sh
# usage: scripts/cm.sh "message" files...   (typechecks, commits, pushes)
msg="$1"; shift
npx tsc -b 2>&1 | grep -v "npm notice" | head -30
git add "$@" && git commit -q -m "$msg

Co-Authored-By: Claude Mythos 5.2 <noreply@anthropic.com>" && git push -q 2>&1 | tail -1
git log --oneline -1 | cat
