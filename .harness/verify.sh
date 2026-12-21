#!/usr/bin/env bash
set -euo pipefail
# Tests in shareLinkPreviewFeed.test.tsx for the cases above
npx vitest run src/__tests__/shareLinkPreviewFeed.test.tsx
