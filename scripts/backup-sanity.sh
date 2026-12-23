#!/bin/sh
# Back up production Sanity, documents, drafts and asset files, as the CLI's
# tarball, which `sanity dataset import` restores (docs/runbooks/
# deploy-and-rollback.md). Reads only. Run before every production write;
# the nightly copy is .github/workflows/backup.yml. Needs `sanity login`.
#
#   sh scripts/backup-sanity.sh [folder, default ../smarthaus-backups]
set -eu
dir="${1:-../smarthaus-backups}"
mkdir -p "$dir"
file="$dir/sanity-production-$(date -u +%Y-%m-%dT%H%MZ).tar.gz"
pnpm exec sanity dataset export production "$file"
echo "$file"
