#!/bin/sh
### Production endpoints for the built-in (system) add-on.
###
### SOURCED (`.`) by scripts/build.sh after derive-app-env.sh, which sets
### VITE_APP_ENV. In its own file so src/test/system-release-env.test.ts can run
### it with exactly the environment Taskcluster passes.
###
### Taskcluster builds the copy Thunderbird ships (xpi-manifest's
### manifests/thundermail.yml) from a fresh clone: no .env, and only
### ADDON_VARIANT, BASE_URL and XPI_OUTPUT_NAME in the environment. Without
### these the XPI bakes no server URL and its background page throws "No Server
### URL provided." at startup. They are the values merge.yml's prod build writes
### to .env, and all of them are visible in the shipped bundle. Exported, so they
### win over a .env; := still lets the caller override any of them.
if [ "${NODE_ENV:-}" = "production" ] && [ "${ADDON_VARIANT:-}" = "system" ] &&
    [ "${VITE_APP_ENV:-}" = "production" ]; then
    : "${VITE_SEND_SERVER_URL:=https://send-backend.tb.pro}"
    : "${VITE_SEND_CLIENT_URL:=https://send.tb.pro}"
    : "${VITE_OIDC_ROOT_URL:=https://auth.tb.pro/realms/tbpro/}"
    : "${VITE_OIDC_CLIENT_ID:=desktop}"
    export VITE_SEND_SERVER_URL VITE_SEND_CLIENT_URL \
        VITE_OIDC_ROOT_URL VITE_OIDC_CLIENT_ID
fi
