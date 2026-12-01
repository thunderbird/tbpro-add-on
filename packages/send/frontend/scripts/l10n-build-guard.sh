#!/bin/sh
### Release guards for the translations submodule (#1090).
###   require     -- fail unless the submodule holds at least one locale's
###                  send.ftl, so a production build cannot ship English-only.
###   dist <dir>  -- fail if anything from the l10n repo (.github/, l10n.toml,
###                  raw .ftl) was copied into build output; Vite inlines the
###                  .ftl it needs, and Firefox reads a stray folder as a locale.
TRANSLATIONS="$(dirname "$0")/../src/l10n/locales/translations"

case "$1" in
require)
    if ! find "$TRANSLATIONS" -mindepth 2 -maxdepth 2 -name send.ftl \
        -not -path '*/en-US/*' 2>/dev/null | grep -q .; then
        echo "ERROR: no translations in $TRANSLATIONS -- a production build would ship English only." >&2
        echo "Run: git submodule update --init" >&2
        exit 1
    fi
    ;;
dist)
    found="$(find "$2" \( -name .github -o -name l10n.toml -o -name '*.ftl' \) -print)"
    if [ -n "$found" ]; then
        echo "ERROR: l10n repo files in build output $2:" >&2
        echo "$found" >&2
        exit 1
    fi
    ;;
*)
    echo "Usage: $0 require | dist <dir>" >&2
    exit 1
    ;;
esac
