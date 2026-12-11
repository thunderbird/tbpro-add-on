#!/bin/sh
### Checks the translations submodule pin against the l10n repo's main (#1090).
### Fails when the pin is not on main (an unmerged branch or a fork commit);
### warns when it trails main or can't be compared. The pin is bumped by hand
### per release; see docs/release-checklist.md.
SUBMODULE=packages/send/frontend/src/l10n/locales/translations
URL=https://github.com/thunderbird/thundermail-add-on-l10n.git
cd "$(dirname "$0")/.." || exit 0

pinned="$(git -c safe.directory='*' ls-tree HEAD "$SUBMODULE" | awk '{print $3}')"
latest=
main="$(mktemp -d)"
trap 'rm -rf "$main"' EXIT
# The low-speed limits turn a stalled connection into the warning below.
if [ -n "$pinned" ] && git init -q "$main" &&
    GIT_HTTP_LOW_SPEED_LIMIT=1000 GIT_HTTP_LOW_SPEED_TIME=30 \
        git -C "$main" fetch -q "$URL" refs/heads/main; then
    latest="$(git -C "$main" rev-parse FETCH_HEAD)"
fi

if [ -z "$pinned" ] || [ -z "$latest" ]; then
    echo "::warning::Could not compare the translations pin (pinned='$pinned', l10n main='$latest')."
elif [ "$pinned" = "$latest" ]; then
    echo "Translations pin is l10n main (${pinned})."
elif git -C "$main" merge-base --is-ancestor "$pinned" FETCH_HEAD 2>/dev/null; then
    echo "::warning::Translations submodule is pinned to ${pinned}, but thundermail-add-on-l10n main is at ${latest}. Bump the pin before the next release (docs/release-checklist.md)."
else
    echo "::error::Translations submodule is pinned to ${pinned}, which is not on thundermail-add-on-l10n main. Pin a commit from main."
    exit 1
fi
