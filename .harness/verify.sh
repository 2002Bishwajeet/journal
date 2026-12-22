#!/usr/bin/env bash
set -euo pipefail

# "Add a test that useDiagnostics passes the recorded starts to buildReport, so removing starts from the reportText() call fails the suite."
run_test() { npx vitest run src/__tests__/diagnosticsShare.test.ts -t 'recorded app starts'; }
run_test

hook=src/hooks/useDiagnostics.ts
backup=$(mktemp)
cp "$hook" "$backup"
trap 'cp "$backup" "$hook"; rm -f "$backup"' EXIT
sed -i 's/includeTitles, starts })/includeTitles })/' "$hook"
! cmp -s "$hook" "$backup"
if run_test; then
    echo 'the test still passes with starts removed from reportText()'
    exit 1
fi
