# Building the Addon Locally

To build the addon locally, you need to install **all** the packages in the monorepo. This is because the backend needed for most operations is inside the `send-backend` package and the rest of the packages contain dependencies to build the addon. You can do this by running the following command from the root of the monorepo:

```sh
# Install all dependencies
pnpm install
```

Build the addon

```sh
lerna run build:dev --scope=addon
```

This outputs an xpi file at `packages/addon`, named after the version in `package.json` with the
dots replaced by hyphens — at 2.0.11, `tbpro-addon-2-0-11.xpi`.

You can use this xpi file to install the addon in your Thunderbird for testing: **Add-ons and
Themes** → gear icon → **Debug Add-ons** → **Load Temporary Add-on…**, then pick the xpi.

If it is talking to a Send stack on your machine, trust that stack's certificate first — the dev
backend is served over TLS with a self-signed one, and without the exception every request the
add-on makes fails the handshake (Gecko reports it as a misleading CORS error). In Thunderbird, go
to **Settings → Privacy & Security → Security**, click **Manage Certificates**, open the
**Servers** tab, click **Add Exception…**, enter `https://localhost:8088`, and click **Get
Certificate**, then confirm. [More on the certificate, including the options that survive a
temporary profile](#the-self-signed-cert-is-the-real-gotcha).

## Testing as the built-in / system add-on (local comm-central build)

The standalone xpi above runs under a standalone add-on id — the stage one
(`tbpro-addon-stage@thunderbird.net`, which is what the source `public/manifest.json` carries) for a
dev build, or the prod one (`tbpro-add-on@thunderbird.net`) when `build` rewrites the manifest for
production. All three ids are defined once, in `src/addonIds.ts`. To test the add-on the way
Thunderbird ships it — as the **built-in / system add-on**
(id `tbpro-system-add-on@thunderbird.net`, loaded from `resource://builtin-addons/thundermail/`,
enabled by default, no install flow) — sync a system-id build into a local comm-central checkout and
rebuild Thunderbird.

### Before you start: a local Thunderbird build

This flow rebuilds Thunderbird from source, so you need a comm-central checkout that already builds
and runs. If you don't have one, follow Thunderbird's
[getting started guide](https://developer.thunderbird.net/thunderbird-development/getting-started)
first. Everything below drives that tree through `TB_COMM_SRC`, which must point at its **source
root** — the directory containing `comm/`. The sync script refuses to run without it.

### The loop

```sh
export TB_COMM_SRC=/Users/you/tb-build/source

cd packages/addon
pnpm run sync:builtin:local          # build against your local Send stack, then sync into the tree

cd "$TB_COMM_SRC"
./mach build faster                  # repackage messenger.jar
./mach run                           # add --temp-profile to start from a clean profile
```

One-time, in the Thunderbird you just launched: trust the Send dev stack's certificate, or every
request the add-on makes fails the TLS handshake. Go to **Settings → Privacy & Security →
Security**, click **Manage Certificates**, open the **Servers** tab, click **Add Exception…**,
enter `https://localhost:8088`, and click **Get Certificate** (then confirm). A `--temp-profile`
run discards the exception, so either use a persistent profile or trust the certificate at the OS
level — see [the TLS options below](#the-self-signed-cert-is-the-real-gotcha).

That is the whole cycle; the rest of this section is what each step does and how to vary it. The
`:local` variant points the add-on at a Send stack on your machine — drop the suffix
(`pnpm run sync:builtin`) to build against the stage hosts in your `.env` instead.

The add-on is vendored in comm-central at
`comm/mail/extensions/builtin-addons/thundermail/extension/` and packaged into `messenger.jar` via
that directory's `jar.mn`. These scripts refresh that copy from this repo's `dist/`:

```sh
# Point at your comm-central source root (the dir containing the `comm/` subdir). Required.
export TB_COMM_SRC=/path/to/your/tb-build/source

# One-shot: build with the system id + rsync into the comm tree
pnpm --filter addon sync:builtin

# …or watch mode: auto re-syncs on every source change
pnpm --filter addon dev:builtin
```

If you already have a build in `dist/` and only want to push it into the tree again, run the sync
on its own — it resolves its own location, so any working directory will do:

```sh
./packages/addon/scripts/sync-to-builtin.sh
```

Note that every build also drops `tbpro-addon-<version>.xpi` beside the package, and the sync does
**not** use it: it rsyncs `dist/` into the comm tree and strips sourcemaps on the way. Passing the
xpi path to the script as an argument is silently ignored. That xpi is for installing the add-on by
hand instead (Add-ons and Themes → gear icon → Debug Add-ons → Load Temporary Add-on).

### Pointing the built-in add-on at a local backend

By default a system build bakes in the prod/stage Send hosts from your `.env`. To build the
**same system add-on** but wired to a locally running Send backend + client, use the `:local`
variants:

```sh
# One-shot: system-id build against localhost + rsync into the comm tree
pnpm --filter addon sync:builtin:local

# …or watch mode
pnpm --filter addon dev:builtin:local

# (or just build, without syncing)
pnpm --filter addon build:dev:system:local
```

These set `ADDON_ENV=local`, which makes `scripts/build.sh` build in Vite's **development** mode
(so `import.meta.env.MODE === 'development'`) and force the localhost URLs into the bundle:

- `VITE_SEND_SERVER_URL=https://localhost:8088`
- `VITE_SEND_CLIENT_URL=http://localhost:5173`
- `VITE_OIDC_ROOT_URL=https://auth-stage.tb.pro/realms/tbpro/` and `VITE_OIDC_CLIENT_ID=desktop`
  (no local Keycloak needed)
- `VITE_SENTRY_DSN=` and `VITE_POSTHOG_PROJECT_KEY=` (blank, so a local build never reports into
  the shared Sentry / PostHog projects), and `VITE_APP_ENV=development`

They're exported as `VITE_*` process env vars, which Vite's `loadEnv` prioritizes over `.env`, so
they win over the prod block your `.env` ends with. Override any of them inline if your local ports
differ, e.g. `VITE_SEND_SERVER_URL=https://localhost:9000 pnpm --filter addon build:dev:system:local`.

**CORS is already handled** — the Send backend auto-allows any `moz-extension://` origin
(`packages/send/backend/src/origins.ts`), and the built-in/system add-on still runs under a
`moz-extension://` origin, so its requests pass CORS with no add-on-side change. Just make sure the
local backend has `SEND_BACKEND_CORS_ORIGINS` set (it throws on startup otherwise) and including
`http://localhost:5173`.

### The self-signed cert is the real gotcha

The Send dev stack serves `https://localhost:8088`
through the tls-dev-proxy (`packages/send/backend/tls-dev-proxy/`) using a self-signed cert
that the proxy generates on first start and keeps in the `dev-tls-certs` volume.
Thunderbird's extension `fetch` can't skip cert validation and gets no interactive prompt at
startup, so an untrusted cert fails the TLS handshake — and Gecko reports that as
`CORS request did not succeed` with `Status code: (null)` (a misleading message: it is *not* a CORS
rejection, which would carry a real status and an "Access-Control-Allow-Origin missing" error). Pick
one of these:

- **Trust the cert at the OS level (survives `--temp-profile`).** Import the proxy cert into the macOS keychain and enable Gecko's enterprise-roots
  support per run:

  ```sh
  mkdir -p packages/send/backend/tls-dev-proxy/certs
  docker compose cp reverse-proxy:/etc/nginx/tls/localhost.crt \
    packages/send/backend/tls-dev-proxy/certs/localhost.crt   # gitignored
  sudo security add-trusted-cert -d -r trustRoot -k /Library/Keychains/System.keychain \
    packages/send/backend/tls-dev-proxy/certs/localhost.crt
  ./mach run --temp-profile --setpref security.enterprise_roots.enabled=true
  ```

  `enterprise_roots` makes Gecko read the macOS keychain; passing it as a `--setpref` means it
  applies even to a fresh temp profile.

- **Add a cert exception in a persistent profile (simplest).** Thunderbird → Settings → Privacy &
  Security → Security → Manage Certificates → *Servers* tab → Add Exception… → enter
  `https://localhost:8088` → Get Certificate → confirm.
  Downside: a `--temp-profile` run discards it, which fights the stale-cache advice below — use a
  named profile (`./mach run -P <profile>`) instead.

- **Skip TLS entirely (fastest).** Point the add-on at the plain-HTTP backend on `:8080`.
  `http://localhost` is a trustworthy secure context in Gecko, so there's no cert and no
  mixed-content block, and it works with `--temp-profile`:

  ```sh
  VITE_SEND_SERVER_URL=http://localhost:8080 pnpm --filter addon build:dev:system:local
  ```

Then, in the comm tree, repackage and run:

```sh
cd "$TB_COMM_SRC"
./mach build faster      # repackages messenger.jar + regenerates built_in_addons.json
./mach run --temp-profile  # --temp-profile is optional; a fresh profile avoids stale built-in caches
```

Notes:

- `build:dev:system` rewrites only the built `dist/manifest.json` to the system id (via
  `scripts/set-system-id.ts`); the source `public/manifest.json` keeps the standalone id. A dev
  build's manifest carries the *stage* id, so the build passes `--allow-stage`; CI's prod repack
  omits it and only accepts the prod id.
- The absolute `url(/fonts/...)` → relative rewrite that the built-in CSS needs (Bug 2036665) is
  already handled by `scripts/build.sh`, so the synced build passes Thunderbird's
  `browser_parsable_css.js` static check.
- Use `--temp-profile` after rebuilds; a stale `addonStartup.json.lz4` / startup cache can otherwise
  drop or mis-resolve the built-in (Bugs 1651838 / 1964408).

## How CI builds the system add-on

Two pipelines build the shipped artifact, and neither of them is the standalone xpi above:

- **GitHub Actions** ([`merge.yml`](../../.github/workflows/merge.yml)): on every merge to `main`
  that touches the add-on or the frontend, a prod `lerna run build --scope=addon` produces
  `tbpro-addon-prod-*.xpi`, which is then repacked onto the system id with `set-system-id.ts` as
  `tbpro-system-add-on-prod-*.xpi` and uploaded as an artifact. The standalone xpi is only the
  input to that repack and is not archived. `create-release` attaches the system xpi to the GitHub
  release — see the root [README](../../README.md#deployment).
- **Taskcluster** ([`.taskcluster.yml`](../../.taskcluster.yml), [`taskcluster/`](../../taskcluster)),
  via Mozilla's [`xpi-template`](https://github.com/mozilla-extensions/xpi-template): on every push
  and pull request it runs the same `build` script with `ADDON_VARIANT=system` and
  `XPI_OUTPUT_NAME=thundermail.xpi`, dev-signs the result, and keeps the version from
  `package.json`. This is the build the Thunderbird side consumes.

Both therefore depend on `scripts/build.sh` honouring `ADDON_VARIANT` and `XPI_OUTPUT_NAME`;
keep that in mind when changing it.
