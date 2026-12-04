#!/usr/bin/env bash
# Build the app for production and (re)start it on :3000 for screenshots and E2E (brief §10: no dev badge).
#   bash scripts/ui/prod-up.sh            # build + start
#   bash scripts/ui/prod-up.sh --no-build # restart only
set -euo pipefail
cd "$(dirname "$0")/../.."
if [ "${1:-}" != "--no-build" ]; then pnpm build > /tmp/sd-build.log 2>&1 || { tail -40 /tmp/sd-build.log; exit 1; }; fi
pid=$(ss -ltnp 2>/dev/null | grep ":3000 " | grep -o "pid=[0-9]*" | cut -d= -f2 | head -1 || true)
[ -n "$pid" ] && kill "$pid" && sleep 1.5
(cd apps/web && SD_GALLERY=1 setsid nohup npx next start -p 3000 > /tmp/sd-start.log 2>&1 < /dev/null &)
for i in $(seq 1 40); do curl -sf --max-time 3 -o /dev/null http://localhost:3000/api/health && { echo "up on :3000"; exit 0; }; sleep 0.5; done
echo "server did not come up"; tail -20 /tmp/sd-start.log; exit 1
