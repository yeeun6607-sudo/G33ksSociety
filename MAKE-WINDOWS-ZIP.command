#!/bin/zsh
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null || ! command -v npm >/dev/null || ! command -v python3 >/dev/null; then
 echo 'Node.js, npm and Python 3 are needed on this Mac to build the ZIP.'
 read '?Press Enter to close.'
 exit 1
fi
npm run build && python3 scripts/package-windows.py
result=$?
if [ "$result" -eq 0 ]; then open deliverables; fi
read '?Press Enter to close.'
exit "$result"
