# Check if environment NODE_ENV has been set to production
if [ "$NODE_ENV" = "production" ]; then
    echo 'Starting production build 🐧'
    # Pre-build makes sure the ID and name are set on the xpi for prod/stage
    bun run scripts/set-id.ts
else
    echo 'Starting development build 🐣'
fi

# Optional Vite mode forwarded to every `vite build`. Empty by default so the
# existing builds keep running in Vite's default production mode.
MODE_ARG=""

### Local backend target (ADDON_ENV=local, via build:dev:system:local).
### Points the bundle at a locally running Send backend + client instead of the
### prod/stage hosts baked into the developer's .env.
if [ "$ADDON_ENV" = "local" ]; then
    echo 'Targeting local backend (localhost) 🏠'
    ### Vite `build` defaults to production mode regardless of NODE_ENV. Force
    ### development so import.meta.env.MODE === 'development': that makes the
    ### frontend probe the local backend for its storage type (api.ts), sets
    ### IS_DEV, and keeps prod Sentry off (sentry.ts). Production mode would
    ### instead assume bucket storage and skip that probe.
    MODE_ARG="--mode development"

    ### Force localhost URLs. Exported so Vite's loadEnv reads them from
    ### process.env, where VITE_* vars take precedence over the .env file — whose
    ### prod block (send.tb.pro / send-backend.tb.pro) would otherwise win via
    ### last-key-wins. Assigned with := so a developer can still override any of
    ### them inline (e.g. a different local port) before invoking the build.
    : "${VITE_SEND_SERVER_URL:=https://localhost:8088}"
    : "${VITE_SEND_CLIENT_URL:=http://localhost:5173}"
    ### No local Keycloak: authenticate against the stage identity provider.
    : "${VITE_OIDC_CLIENT_ID:=desktop}"
    : "${VITE_OIDC_ROOT_URL:=https://auth-stage.tb.pro/realms/tbpro/}"
    ### Keep local builds out of the shared Sentry / PostHog projects.
    : "${VITE_SENTRY_DSN:=}"
    : "${VITE_POSTHOG_PROJECT_KEY:=}"
    ### Local means development, whatever the derivation below would have said.
    : "${VITE_APP_ENV:=development}"
    export VITE_SEND_SERVER_URL VITE_SEND_CLIENT_URL \
        VITE_OIDC_CLIENT_ID VITE_OIDC_ROOT_URL \
        VITE_SENTRY_DSN VITE_POSTHOG_PROJECT_KEY

    echo "  VITE_SEND_SERVER_URL=$VITE_SEND_SERVER_URL"
    echo "  VITE_SEND_CLIENT_URL=$VITE_SEND_CLIENT_URL"
    echo "  VITE_OIDC_ROOT_URL=$VITE_OIDC_ROOT_URL"
    ### CORS: the Send backend auto-allows any moz-extension:// origin
    ### (origins.ts), and the built-in/system add-on still runs under a
    ### moz-extension:// origin, so its requests pass CORS unchanged. The local
    ### backend must still have SEND_BACKEND_CORS_ORIGINS set (it throws
    ### otherwise) and include $VITE_SEND_CLIENT_URL, and Thunderbird must trust
    ### the self-signed https://localhost cert (used for fetch + wss uploads).
fi

### Declare the environment this XPI is being built FOR. Shared with the web
### bundle build -- one copy so the add-on and the SPA can never map the same
### CI signal to different environment names. See the rationale in
### derive-app-env.sh (why it is load-bearing for menu.ts / background.ts /
### THUNDERMAIL_HOST, and why an unset value is left to .env outside CI).
. "$(dirname "$0")/../../send/frontend/scripts/derive-app-env.sh"

### Production endpoints for the built-in (system) add-on. Taskcluster builds
### the copy Thunderbird ships (xpi-manifest's manifests/thundermail.yml) from a
### fresh clone: no .env, and only ADDON_VARIANT, BASE_URL and XPI_OUTPUT_NAME
### in the environment. Without these the XPI bakes no server URL and its
### background page throws "No Server URL provided." at startup. They are the
### values merge.yml's prod build writes to .env, and all of them are visible in
### the shipped bundle. Exported, so they win over a .env; := still lets the
### caller override any of them.
if [ "$NODE_ENV" = "production" ] && [ "$ADDON_VARIANT" = "system" ] &&
    [ "${VITE_APP_ENV:-}" = "production" ]; then
    : "${VITE_SEND_SERVER_URL:=https://send-backend.tb.pro}"
    : "${VITE_SEND_CLIENT_URL:=https://send.tb.pro}"
    : "${VITE_OIDC_ROOT_URL:=https://auth.tb.pro/realms/tbpro/}"
    : "${VITE_OIDC_CLIENT_ID:=desktop}"
    export VITE_SEND_SERVER_URL VITE_SEND_CLIENT_URL \
        VITE_OIDC_ROOT_URL VITE_OIDC_CLIENT_ID
fi

### A production XPI's only configuration is what it bakes in, so refuse to
### build one that is missing any of it.
if [ "$NODE_ENV" = "production" ]; then
    node scripts/check-release-env.mjs || exit 1
fi

# Get version from package.json and replace dots with hyphens
VERSION=$(jq -r .version < package.json | sed 's/\./-/g')
XPI_OUTPUT_NAME="${XPI_OUTPUT_NAME:-tbpro-addon-${VERSION}.xpi}"

# Remove old builds
rm -rf dist

mkdir -p dist/assets

### _locales/<locale>/messages.json is generated from the Fluent addon.ftl
### files into public/ (gitignored), so it lands in dist/ with the copy below.
echo "=============== _locales ======================================="
if ! node scripts/gen-locales.mjs; then
    echo "ERROR: _locales generation failed" >&2
    exit 1
fi

### this should get copied automatically when compiling a page
cp -R public/* dist/

### Bundle the webfonts referenced by the extension/management CSS.
### The send-frontend styles declare @font-face rules pointing at
### url(/fonts/Inter/...) and url(/fonts/Metropolis/...). Those font files live
### in the send-frontend package, not in this add-on's public/ dir, so without
### them the packaged add-on ships CSS that references resources missing from
### the bundle. Thunderbird's static browser_parsable_css.js check then resolves
### every url() and crashes on the first missing font
### (resource://builtin-addons/.../fonts/Inter/Inter-Regular.woff2). See Bug
### 2036665. subset-fonts.mjs writes a Latin-subset, woff2-only copy to
### dist/fonts so the absolute /fonts/ urls resolve from the add-on root while
### keeping the bundle small.
echo "================================================================"
echo "=============== webfonts ======================================="
node scripts/subset-fonts.mjs

echo "================================================================"
echo "=============== extension UI ==================================="
### Extension UI
vite build --config vite.config.extension.js $MODE_ARG
cp -R dist/extension/assets/* dist/assets/
cp -R dist/extension/*.* dist/
if [ -d dist/extension/chunks ]; then
    mkdir -p dist/chunks
    cp -R dist/extension/chunks/* dist/chunks/
fi
rm -rf dist/extension

echo "================================================================"
echo "=============== management page================================="
### Management page, commenting out for now
vite build --config vite.config.management.js $MODE_ARG
cp -R dist/pages/assets/* dist/assets/
cp -R dist/pages/*.* dist/
if [ -d dist/pages/chunks ]; then
    mkdir -p dist/chunks
    cp -R dist/pages/chunks/* dist/chunks/
fi


echo "================================================================"
echo "=============== rewrite font urls =============================="
### The bundled CSS (from send-frontend's fonts.css) declares @font-face rules
### with absolute url(/fonts/...). When the add-on is loaded as a built-in
### add-on, an absolute /fonts/ url resolves against the resource:// protocol
### root (resource://builtin-addons/fonts/Inter/...) instead of the add-on's own
### directory, so the fonts 404 and Thunderbird's static browser_parsable_css.js
### check crashes (Bug 2036665). The CSS lives in dist/assets/ and the fonts in
### dist/fonts/, so rewrite the absolute url(/fonts/...) to a relative
### url(../fonts/...) that resolves inside the add-on's own directory.
###
### The url() value may be quoted or bare: production (minified) builds emit
### url(/fonts/...) while dev/unminified builds preserve the source quotes,
### url('/fonts/...'). Capture the optional quote ((["\x27]?), \x27 = ') and
### re-emit it so both forms are rewritten — a quote-blind regex silently
### leaves dev builds absolute and re-introduces the crash above.
find dist/assets -name '*.css' -exec perl -pi -e 's{url\((["\x27]?)/fonts/}{url($1../fonts/}g' {} +

### Fail the build if any absolute /fonts/ url() survived the rewrite, so a
### broken bundle can never silently ship and crash browser_parsable_css.js.
if grep -REq "url\((['\"]?)/fonts/" dist/assets/*.css; then
    echo "ERROR: absolute /fonts/ url() survived rewrite — would crash browser_parsable_css.js" >&2
    grep -REn "url\((['\"]?)/fonts/" dist/assets/*.css >&2
    exit 1
fi

echo "================================================================"
echo "=============== sanitize parsable css =========================="
### Thunderbird's static browser_parsable_css.js check (Bug 2036665) rejects a
### handful of declarations that autoprefixer / vendored libs leak into the
### bundled CSS:
###   * -moz-column-gap          -> not a real Gecko property (the standard
###                                 column-gap is emitted right alongside it)
###   * -webkit-text-size-adjust -> value rejected by Gecko's parser
###   * :global(...)             -> Vue scoped-CSS wrapper left unprocessed
### Drop the two dead vendor-prefixed declarations and unwrap :global(X) -> X so
### the packaged add-on passes the static check.
find dist/assets -name '*.css' -exec perl -pi -e \
  's/-moz-column-gap:[^;}]*;?//g; s/-webkit-text-size-adjust:[^;}]*;?//g; s/:global\(([^)]*)\)/$1/g;' {} +

echo "================================================================"
echo "=============== background.js =================================="
### Build `background.js` as a library
vite build --config vite.config.background.js $MODE_ARG
cp -R dist/background/* dist/
# cp -R dist/background/*.map dist/f
# cp -R dist/background/manifest.json dist/
rm -rf dist/background

rm -rf dist/pages

### When building the system/built-in add-on variant (ADDON_VARIANT=system),
### rewrite the built dist manifest's prod id to the system add-on id
### (tbpro-system-add-on@thunderbird.net) so the local build matches the id
### Thunderbird ships it under and exercises the id-keyed runtime guards
### (installGate.ts / selfUninstall.ts). Operates on the built copy only — the
### source public/manifest.json keeps the prod id. Reuses set-system-id.ts, the
### same script CI uses when repacking the system XPI.
if [ "$ADDON_VARIANT" = "system" ]; then
    echo "================================================================"
    echo "=============== system add-on id ==============================="
    ### --allow-stage: a dev build's dist manifest carries the STAGE id (set-id.ts
    ### only runs for prod), so accept STAGE too. CI's prod-XPI repack omits the
    ### flag and keeps its strict PROD-only guard.
    bun run scripts/set-system-id.ts dist/manifest.json --allow-stage
fi

### Scope the token-bridge content script to remote app origins only for
### production. public/manifest.json lists localhost matches (http://localhost/*
### and https://localhost/*) so local dev builds inject the bridge into the local
### Send app, but a released build must not trust any localhost page: the bridge
### forwards messages to the privileged background (OIDC tokens, encryption
### passphrase), and the same-origin guard in token-bridge.js does not stop a
### hostile page that is itself served from localhost. Strip ALL localhost
### matches here for prod; non-prod builds keep localhost for dev.
###
### Match on host (not an exact string): a bare-string equality check silently
### lets any new localhost variant (e.g. the https://localhost/* added for local
### HTTPS dev) leak into the shipped manifest. Parse each pattern's host and drop
### it if the host is localhost or a loopback IP, regardless of scheme/port.
if [ "$NODE_ENV" = "production" ]; then
    echo "================================================================"
    echo "=============== prod: drop localhost bridge match =============="
    tmp_manifest="$(mktemp)"
    jq '
      def is_localhost:
        # pattern looks like scheme://host/path-glob ; extract the host
        (capture("^[^:]+://(?<host>[^/]+)") // {host:""}).host
        # strip an optional :port (match patterns do not use ports, but be safe)
        | sub(":[0-9]+$"; "")
        | . == "localhost" or . == "127.0.0.1" or . == "[::1]";
      (.content_scripts[].matches) |= map(select(is_localhost | not))
    ' dist/manifest.json > "$tmp_manifest"
    mv "$tmp_manifest" dist/manifest.json
fi

cd dist
# Create xpi with version number
zip -r -FS "../${XPI_OUTPUT_NAME}" *

echo 'Add-on build complete 🎉'
