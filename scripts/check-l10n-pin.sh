#!/bin/sh
### Warns (never fails) when the translations submodule is pinned to anything
### other than the l10n repo's main (#1090). The pin is bumped by hand per
### release; see docs/release-checklist.md.
SUBMODULE=packages/send/frontend/src/l10n/locales/translations
URL=https://github.com/thunderbird/thundermail-add-on-l10n.git
cd "$(dirname "$0")/.." || exit 0

pinned="$(git -c safe.directory='*' ls-tree HEAD "$SUBMODULE" | awk '{print $3}')"
latest="$(git ls-remote "$URL" refs/heads/main | awk '{print $1}')"
if [ -z "$pinned" ] || [ -z "$latest" ]; then
    echo "::warning::Could not compare the translations pin (pinned='$pinned', l10n main='$latest')."
elif [ "$pinned" != "$latest" ]; then
    echo "::warning::Translations submodule is pinned to ${pinned}, but thundermail-add-on-l10n main is at ${latest}. Bump the pin before the next release (docs/release-checklist.md)."
else
    echo "Translations pin is l10n main (${pinned})."
fi
