#!/bin/sh
### Release guards for the translations submodule (#1090).
###   require     -- fail unless the submodule holds send.ftl and addon.ftl
###                  (the files l10n.toml declares) for every SHIPPED_LOCALES
###                  entry, so production cannot ship English.
###   dist <dir>  -- fail if anything from the l10n repo (.github/, l10n.toml,
###                  raw .ftl) was copied into build output; Vite inlines the
###                  .ftl it needs, and Firefox reads a stray folder as a locale.
HERE="$(cd "$(dirname "$0")" && pwd)"
TRANSLATIONS="$HERE/../src/l10n/locales/translations"

case "$1" in
require)
    shipped="$(node --input-type=module -e "const m = await import('file://$HERE/../src/l10n/shipped.mjs'); console.log(m.SHIPPED_LOCALES.join(' '))")" || exit 1
    for locale in $shipped; do
        for file in send.ftl addon.ftl; do
            if [ ! -f "$TRANSLATIONS/$locale/$file" ]; then
                echo "ERROR: no $locale/$file in $TRANSLATIONS -- a production build would ship $locale in English." >&2
                echo "Run: git submodule update --init" >&2
                exit 1
            fi
        done
    done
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
