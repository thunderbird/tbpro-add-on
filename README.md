# TB Pro Addon

Welcome to the TB Pro Addon monorepo! It is meant to house all the projects that are combined to create the tbpro addon.
The packages inside this monorepo are:

- `send-suite`: The umbrella package for Thunderbird Send (`packages/send`). It holds the scripts that set up and reset the Send `.env` files and the design docs under `docs/`.
- `send-frontend`: The frontend code for the Thunderbird Send webapp. It is a Vite app that uses Vite as a build tool.
- `send-backend`: The backend code for the Thunderbird Send webapp. It is a Node.js app that uses Express as a web server and postgres as a database.
- `send-suite-e2e`: The Playwright E2E suites (`packages/send/e2e`) — one set runs against a local dev stack, the other against production from BrowserStack.
- `addon`: The Thundermail add-on code. This puts everything together and outputs a single xpi (addon package). It depends on `send-frontend` to build.

This includes the Thunderbird Send webapp and the Thunderbird Send extension.
This monorepo is managed using [Lerna](https://lerna.js.org/) and [pnpm](https://pnpm.io/).

## Prerequisites

- [Node.js](https://nodejs.org/en/download/), [pnpm](https://pnpm.io/installation) and
  [bun](https://bun.sh/). The exact versions live in [`mise.toml`](./mise.toml) at the repo root,
  and [mise](https://mise.jdx.dev/) installs all three for you (see below).
- [Docker](https://www.docker.com/get-started/) with the [Compose](https://docs.docker.com/compose/install/) plugin
- `rsync`, `jq` and `zip` — the backend's Docker build context and the add-on/frontend builds shell out to these (preinstalled on macOS and most Linux distros)

## Environment setup

### Toolchain: Node, pnpm and bun

The recommended way to get the right versions of Node, pnpm and bun is [mise](https://mise.jdx.dev/).
Once it is hooked into your shell, `cd`-ing into this repo makes the pinned versions from
`mise.toml` active automatically, and any other project you work on keeps its own.

```sh
# 1. Install mise (or: brew install mise / your package manager — https://mise.jdx.dev/installing-mise.html)
curl https://mise.run | sh

# 2. Hook it into your shell, then open a new shell
#    bash:
echo 'eval "$(~/.local/bin/mise activate bash)"' >> ~/.bashrc
#    fish:
echo '~/.local/bin/mise activate fish | source' > ~/.config/fish/conf.d/mise.fish
#    (zsh and others: https://mise.jdx.dev/installing-mise.html#shells)

# 3. From the repo root, install the pinned toolchain
mise install
```

`lerna` is a dev dependency of the repo, so `pnpm exec lerna ...` always works. Installing it
globally just lets you type the bare `lerna ...` commands used throughout these docs:

```sh
pnpm install -g lerna
```

### Dependencies and the Send stack

To get started, you need to install the dependencies for the monorepo. You can do this by running the following command from the root of the monorepo:

```sh
pnpm install --filter @thunderbird/tbpro-add-on && lerna run bootstrap
```

`bootstrap` installs the backend's dependencies and generates the Prisma client, which is what
host-side backend commands (`pnpm typecheck`, `pnpm test`, prisma) need. It is not a prerequisite
for starting the stack.

Then run the full stack (you can use this command anytime you want to run the application back
again):

```sh
pnpm run dev:send
```

That is all the Send stack needs. `dev:send` copies any missing `.env` from its `.env.sample` and
regenerates the backend's Docker build context before calling `docker compose`, so a fresh checkout
or a new worktree comes up on one command. Both are files that are generated rather than checked
in, which is why they used to have to be created by hand first. An `.env` you already have is left
untouched.

The add-on has its own `.env`, which is not part of the stack and is still copied by hand:

```sh
pnpm --filter addon run setup
```

It prompts for a `Y` and then **overwrites** any `.env` you already have in that package, so back
yours up first if it holds anything you care about. Two footguns, which also apply to
`pnpm --filter send-suite run setup` (the script that *resets* the Send `.env` files):

- Keep the `run`. `pnpm --filter addon setup` matches pnpm's own `setup` command and fails
  with `Unknown option: 'recursive'`.
- Don't pipe the `Y` into `lerna run setup` — the prompt never reaches the script and the command
  hangs. Use the `pnpm ... run setup` form above in scripts.

Congrats! Now you should be able to see the app on `http://localhost:5173/` and the backend running on `https://localhost:8088/`

The backend is served over TLS with a self-signed certificate. Visit `https://localhost:8088/`
once and accept it, or the app will load while every API call quietly fails.

In order to login, you must create a new account. Click the "Or register" link and follow the prompts to create an account, which will then log you in to your local instance of Send.

## Addon

### Building locally

To build the addon locally, you need to install **all** the packages in the monorepo. This is because the backend needed for most operations is inside the `send-backend` package and the rest of the packages contain dependencies to build the addon. You can do this by running the following command from the root of the monorepo:

```sh
# Install all dependencies
pnpm install
```

Build the addon

```sh
lerna run build:dev --scope=addon
```

That produces an xpi you can load by hand. (`build`, without `:dev`, is the production build CI
runs: it rewrites `public/manifest.json` for the environment in your `.env` before bundling, so
reach for it only when you mean to.) To test the add-on the way Thunderbird ships it — as the
built-in system add-on inside a local Thunderbird build — see
[the add-on README](./packages/addon/README.md#testing-as-the-built-in--system-add-on-local-comm-central-build).

## Contributing user-facing strings

All user-visible text is Fluent (`.ftl`); English lives in
`packages/send/frontend/src/l10n/locales/en-US/` and translations arrive through a git submodule
(optional for development: clone with `--recurse-submodules`, or run `git submodule update --init`, to
see them). Read [docs/l10n-string-authoring.md](./docs/l10n-string-authoring.md) before adding or
changing a string, and run `pnpm lint:ftl` in `packages/send/frontend`.

## Pre-commit hooks

We use `lint-staged` + `husky` to run prettier and eslint on staged files.

The shell script lives on [.husky/pre-commit](./.husky/pre-commit)

### Testing hooks

Add this line to the end of [.husky/pre-commit](./.husky/pre-commit)

`exit 1`

Make sure you commit a file you want to run `lint-staged` on

Run this command:

```
git commit -m "testing pre-commit code"
# A commit will not be created
```

You should see the output of the hook as if you actually commited your files.

### Skipping hooks

If for some reason you're confident on a change and would like to skip pre-commit hooks. Add `--no-verify` at the end of your commit command.

### More about hooks

[Here](https://typicode.github.io/husky/how-to.html#testing-hooks-without-committing) you can read more.

### Authentication

Users sign in with their Thundermail account. The frontend runs an OIDC flow against the
Thunderbird Accounts identity provider (Keycloak — `VITE_OIDC_ROOT_URL` / `VITE_OIDC_CLIENT_ID`)
and hands the resulting bearer token to the backend, which introspects it
(`OIDC_TOKEN_INTROSPECTION_URL`), finds or creates the matching Send user, and issues its own jwt
tokens: an access token and a refresh token, each stored as a secure, http-only cookie. Those
cookies ride along on every request to the backend automatically, and decoding the access token
is how the backend knows who is making the request (userId, email, tier). The access cookie lives
for a fixed `JWT_EXPIRY_IN_MILLISECONDS` (one hour) and the refresh cookie for
`JWT_REFRESH_TOKEN_EXPIRY_IN_DAYS` (one week); neither follows the OIDC token's expiry. (OIDC
sign-in passes the introspected `exp` to `registerTokens()` meaning to align the refresh token with
it, but the cookie's `Max-Age` is always the one-week default and the `exp` arithmetic treats the
epoch timestamp as a duration, so the override has no useful effect today.) `GET /api/auth/refresh`
mints a new access cookie from the refresh cookie, and once that expires too the user has to log in
again.

A local stack also accepts password login (`ALLOW_PUBLIC_LOGIN` / `VITE_ALLOW_PUBLIC_LOGIN`, on in
the samples), which skips OIDC and sets the same cookies — that is what "Or register" on the
login screen uses, and what the E2E tests run on.

# Deployment

## Releasing a new version (stage)

Every time you merge to the `main` branch, a new version of the application is automatically deployed to our staging environments. This is done through GitHub Actions and you can see the workflow [here](./.github/workflows/merge.yml). To ensure that our deployments are consistent, you have to bump the version of the packages you changed in their respective `package.json` files. In the case of the addon, you also need to update the version in `packages/addon/public/manifest.json` file to match the version set on `package.json`.

## Releasing a new version to production

Before you start, work through [docs/release-checklist.md](./docs/release-checklist.md) (bumping the
translations pin).

After validating that the changes work as expected on staging, run the
[`create-release`](./.github/workflows/create-release.yml) workflow from the Actions tab. It takes
the production artifacts a `main` build already produced, attaches them to a draft GitHub release,
and works the tag out from `packages/addon/public/manifest.json`. Publishing that draft is what
triggers the [`release.yml`](./.github/workflows/release.yml) workflow that deploys to production, so
it doubles as the confirmation step — unless you tick the workflow's `publish` input, which skips the
draft and releases straight away.

It attaches whichever of these the source build produced; the frontend and backend assets are skipped
when that part of the codebase did not change:

- `ecr_tag.zip` — the backend image tag
- `dist-web-prod.zip` — the Send web bundle
- `tbpro-system-add-on-prod-*.xpi` — the system add-on

The add-on is no longer published to ATN. The system add-on ships inside Thunderbird, so the
`.xpi` on the release is the hand-off to comm-central rather than something CI uploads anywhere.

Alongside the GitHub Actions above, the repo is also wired into Mozilla's Taskcluster through
[`xpi-template`](https://github.com/mozilla-extensions/xpi-template) ([`.taskcluster.yml`](./.taskcluster.yml),
[`taskcluster/`](./taskcluster)). On every push and pull request it builds the system add-on from
source (`lerna run build --scope addon` with `ADDON_VARIANT=system`, output `thundermail.xpi`) and
dev-signs it, which is the build pipeline the Thunderbird side consumes. It needs nothing from you
beyond keeping `packages/addon` buildable.

### Release versioning

We use semantic versioning for the packages, but a release is tagged from a single source of truth:
the version in [`packages/addon/public/manifest.json`](./packages/addon/public/manifest.json). That is
the file `create-release` reads to work out the tag. So before releasing, make sure that version is
the one you mean, and that the packages you changed have had their own `package.json` versions bumped
to match.

You rarely have to bump by hand: the [`Bump Package Versions`](./.github/workflows/bump-versions.yml)
workflow (run it from the Actions tab) runs [`scripts/bump-versions.js`](./scripts/bump-versions.js),
which bumps the patch version of every package *and* both manifests together and opens a
`chore: bump package and manifest versions` PR. Merging that PR is what keeps the versions in
lockstep.

## Monorepo

### Project management

Each project inside the `packages` folder, contains a `package.json` where the `name` is used as the reference for command execution (we'll call this the package name). Each package is declared inside the `pnpm-workspace.yaml` and `lerna.json` files.

## Install all dependencies

If you run `pnpm install` from the root. This command will install **all the dependencies** for all the packages inside the workspace.

## Install partial dependencies

If you want to install only the dependencies for the projects you need, you can run the filter command and pass a glob pattern matching the ones you want. For example. If you want to install all dependencies for `send`, you can run

`pnpm install --filter "send-*"`

This will only install the dependencies where the package name starts with `send-`.

## Running commands

_Note: Make sure you install the dependencies you need before running your commands._

You can run any package's commands by running the following:

`lerna run <your-command> --scope=<package-name>`

For example, if I want to build the add-on, I can run

`lerna run build --scope=addon`

The `lerna run ... --scope=<package>` form works from anywhere, because it runs the script inside
that package. A bare `pnpm exec playwright`, by contrast, only resolves inside
`packages/send/e2e`. See the [E2E README](./packages/send/e2e/README.md) for the E2E suites.

