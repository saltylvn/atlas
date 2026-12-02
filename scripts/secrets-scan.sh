#!/bin/sh
# Scans the commits on this branch that are not on main for committed secrets, with gitleaks:
# the same tool CI runs. Local, so it works when GitHub's free Actions minutes are used up
# (they ran out on 24 Nov 2026). Findings are redacted in the output.
#
# Install once: brew install gitleaks   (MIT licence; 8.30.1 when this was written)

set -eu

if ! command -v gitleaks >/dev/null 2>&1; then
  echo "secrets scan: gitleaks is not installed. Install it with: brew install gitleaks" >&2
  exit 1
fi

# With no origin/main to compare against (a fresh clone, offline), scan the last 50 commits.
if git rev-parse --verify --quiet origin/main >/dev/null; then
  range="origin/main..HEAD"
else
  range="-50"
fi

exec gitleaks git --redact --no-banner --log-opts="$range" .
