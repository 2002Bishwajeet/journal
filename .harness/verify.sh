#!/usr/bin/env bash
set -euo pipefail
T=src/__tests__/mcpHosted.test.ts

# "A registered client that has not finished a sign-in is removed after one hour; one that has keeps its present lifetime."
npx vitest run "$T" -t "client that (never signed in|signed in keeps)"

# "The limit for sign-in pages across all clients allows at least 300 a minute; the limits per IP stay."
npx vitest run "$T" -t "from all IPs together|limits registrations and consent pages per client IP"

# "Tests with a fake clock cover a client that was never used, one that signed in, and a sign-in that takes 30 minutes."
npx vitest run "$T" -t "never signed in|signed in keeps|sign-in that takes 30 minutes"
