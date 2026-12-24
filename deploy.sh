#!/usr/bin/env bash
# Deploy glyphshift.app (Cloudflare Pages project "glyphshift").
# Needs a Cloudflare login: `npx -p node@22 -p wrangler@4 wrangler login` once, or CLOUDFLARE_API_TOKEN in the environment.
# With more than one Cloudflare account, also set CLOUDFLARE_ACCOUNT_ID.
# Usage: ./deploy.sh            -> production deploy of site/ + functions/
#        ./deploy.sh --preview  -> preview deploy (branch "preview"), production untouched
#        ./deploy.sh --check    -> only list the project's recent deployments (auth check)
set -euo pipefail
cd "$(dirname "$0")"
# Refuse to deploy a page with a missing or empty translation (prints what is wrong).
if [ "${1:-}" != "--check" ]; then
  python3 tools/check_i18n.py
  python3 tools/render_homes.py --check
fi
if [ "${1:-}" = "--check" ]; then
  exec npx --yes -p node@22 -p wrangler@4 wrangler pages deployment list --project-name glyphshift
fi
BRANCH=main
[ "${1:-}" = "--preview" ] && BRANCH=preview
exec npx --yes -p node@22 -p wrangler@4 wrangler pages deploy site --project-name glyphshift --branch "$BRANCH" --commit-dirty=true
