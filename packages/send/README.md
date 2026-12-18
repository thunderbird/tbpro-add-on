# Thunderbird Send

Thunderbird Send is an end-to-end encrypted file sharing solution, allowing you to safely encrypt, password-protect and send files through our [website](https://send.tb.pro/) or from inside Thunderbird Desktop, where it ships as part of the built-in Thundermail add-on (built from [`packages/addon`](../addon/README.md)).

Send is part of [Thundermail](https://thundermail.com/) — or feel free to follow the guide below to run a local or self-hosted version for yourself!

Quick Links:
1. [Stack Overview](#stack-overview)
2. [Getting Started](#getting-started)
3. [Debugging](./docs/Debugging.md)
4. [Troubleshooting](./docs/Troubleshooting.md)
5. [Testing](./docs/Testing.md)
6. [Rate limiting](./docs/Ratelimiting.md)

## Stack Overview
| Component               | Technology   |
| ------------------------ | ------------------- |
| Cloud Storage | [MinIO fork](https://silo.pgsty.com/)(dev) / [Backblaze B2](https://www.backblaze.com/apidocs) (prod)|
| Database | [PostgreSQL](https://www.postgresql.org/)|
| Backend | [Express.js](https://expressjs.com/) (TypeScript)|
| Frontend| [Vue.js](https://vuejs.org/) (TypeScript) |
| Rate limiting| [Redis](https://redis.io/docs/latest/)|

## Getting started

We have a detailed getting started guide in [our wiki](https://github.com/thunderbird/send-suite/wiki)

### Prerequisites

- [Docker](https://www.docker.com/get-started/) with Compose v2 (Docker Desktop, OrbStack, Colima, …).
- [mise](https://mise.jdx.dev/), which installs pnpm and Node with the correct version

### Quick start

We use [mise](https://mise.jdx.dev/) as our version manager and it is the recommended install method. To get set up, follow these instructions:

  1. Install mise (or: brew install mise / your package manager — https://mise.jdx.dev/installing-mise.html)
   ```sh
    curl https://mise.run | sh
   ```
  2. Hook it into your shell, then open a new shell following these [instructions](https://mise.jdx.dev/shell-setup.html)

  3. From the repo root, install the pinned toolchain
  ```sh
    mise install
  ```

From the **repo root**:

```sh
pnpm run dev:send
```

That is the whole setup, and `pnpm run dev:send` is also how you start the stack again later.
It runs `scripts/dev-send.sh`, which:

1. Copies each missing `.env` from its `.env.sample` (in `frontend/`, `backend/` and `e2e/`). It
   never changes an `.env` you already have.
2. Generates the backend image's build context (`backend/.docker-build`).
3. Runs `docker compose up --build`.
4. Follows the container logs. Ctrl-C stops following the logs; the stack keeps running. To start
   without following the logs, run `./scripts/dev-send.sh --detach` instead.

Once it is up:

| URL / port               | What                                               |
| ------------------------ | -------------------------------------------------- |
| `http://localhost:5173`  | Frontend (Vite dev server), the web app            |
| `https://localhost:8088` | TLS dev proxy in front of the backend              |
| `localhost:8080`         | Backend                                    |
| `localhost:9000`         | MinIO backend    |
| `localhost:9001`         | MinIO console  ( Log in with minioadmin / minioadmin) |
| `localhost:5555`         | Prisma Studio -- DB GUI   |
| `localhost:9229`         | Node debugger ([see Debugging](./docs/Debugging.md#vscode-debugger-for-the-backend)) |
| `localhost:6379`         | Redis         |

To stop the stack, run `docker compose down` from the repo root. Add `-v` to also delete the
database, Redis data and the dev certificate.

>[!TIP]
> Setting up an alias to stop and tear down the stack can be useful. For example in your shell config file: `alias burnit="docker compose down -v"` 

#### Resetting your `.env` files

> [!WARNING]
> This **overwrites** every `.env` in `frontend/`, `backend/` and `e2e/` with its sample. It asks you
> to confirm with `Y` first.

```sh
pnpm --filter send-suite run setup
```

### Setting up the environment

> Upgrade note (existing checkouts): the backend now declares a Prisma
> `directUrl`, so schema commands need `DIRECT_DATABASE_URL` as well as
> `DATABASE_URL`, or they fail with `P1012`. `compose.yml` supplies it to the
> backend container, but add it to `packages/send/backend/.env` too (copy the
> line from `.env.sample`) if you run prisma from the host. Locally there is no
> connection pooler, so it equals `DATABASE_URL`.
>
> Production images no longer run `prisma generate` on boot -- the client is
> generated at image build. The dev entrypoint still regenerates, because
> compose mounts a named volume over `/app/node_modules` that shadows the
> image's client, so a host-side `pnpm db:generate` cannot reach the container.
> After editing `prisma/schema.prisma`, restart the backend service, or run
> `docker compose exec backend pnpm db:migrate`.

### Internal service-to-service endpoints

The backend exposes read-only internal endpoints for other Thunderbird services
(today: Accounts reading a user's Send storage usage via
`GET /api/internal/users/:sub/storage`). They are authenticated with a static
high-entropy integration key issued by Send, configured through
`INTERNAL_API_KEYS` in `packages/send/backend/.env` as a comma-separated list of
`label:key` pairs (e.g. `accounts:<key1>,accounts-prev:<key2>`). The label
identifies the caller in audit logs and the multi-key form enables zero-downtime
rotation. With no key configured the endpoints fail closed (503); an invalid or
missing key is rejected 401. Keys must be delivered only via a secret store,
never chat or email. See the commented entry in `backend/.env.sample`.

### Working on the Thunderbird add-on

Send ships inside Thunderbird as part of the built-in Thundermail add-on, which is built from
`packages/addon`. To build it and point it at this local stack, follow the
[`packages/addon` README](../addon/README.md). Nothing is submitted to ATN anymore. The root
[README](../../README.md#deployment) describes how a release is cut. The old standalone
"Thunderbird Send" add-on is no longer built; removing what is left of it is tracked in
[#1243](https://github.com/thunderbird/tbpro-add-on/issues/1243).

### Public login

Local password login — registering an account on your own stack, no Mozilla Account involved — is
on by default: both `.env.sample` files ship `ALLOW_PUBLIC_LOGIN=true` and
`VITE_ALLOW_PUBLIC_LOGIN=true`. Set them to `false` in `packages/send/backend/.env` and
`packages/send/frontend/.env` to require OIDC instead.

### Working locally

1. Make sure your browser trusts the self-signed certificate at `https://localhost:8088/`.

    To add an exception by hand in Firefox, open Settings → `Privacy & Security`. Under `Certificates`, click `View Certificates…`, then:
      1. Click on Servers tab
      2. Click on "Add Exception"
      3. Add https://localhost:8088
      4. Click "Get Certificate"
      5. Click "Confirm Security Exception"

2. Then, you can open `http://localhost:5173/login`
3. You can register a new account or use one of the seeded users. Seeded users use the password, DB_SEEDED_USER_PASSWORD, defined in the `.env.sample` as `password123!`. You can set your own in your `.env` file. If nothing is defined, it sets the password as `password`. Accounts that you can use:

    | Email | Tier|
    |-------|-----|
    | free@example.com| Free|
    | pro@example.com| Pro|
    |ephemeral@example.com | Ephemeral| 
    | admin@example.com | Pro|

4. After logging in, go to `My Files` in the sidebar

From here, you can do things like create folders, upload files to folders, and create share links. (Note that the share links will only be valid on your machines, since they'll have `localhost` addresses.)

## TB Extension

### Building the TB Extension for development

If this is the first time you're building the extension, you'll need to install the tooling on the host:

```sh
# Install frontend dependencies
pnpm i --filter send-frontend
```

Build the web app:

```sh
lerna run build:web --scope=send-frontend
```

`build:dev` and `build` additionally run the old standalone add-on build, which is dead and broken —
see [#1243](https://github.com/thunderbird/tbpro-add-on/issues/1243). For add-on development, build
`packages/addon` instead.

## Sentry

Make sure you ask the team for `VITE_SENTRY_AUTH_TOKEN`


## Releasing

In order to keep track of our releases, we need to bump the versions in the `frontend` and `backend` `package.json` files whenever we change them. The usual way is the `Bump Package Versions` workflow in the repo's Actions tab: it runs [`scripts/bump-versions.js`](../../scripts/bump-versions.js), which bumps the patch version of every package in the monorepo together with the add-on and frontend `manifest.json` files, and opens a PR with the result. To bump a single package by hand instead, move to its directory and run `pnpm version patch` (you can use minor or major depending on your needs). The frontend requires its `public/manifest.json` to match, which its `postversion` hook (`scripts/bump.ts`) takes care of; the backend has no companion file to keep in sync — the image tag the deployment runs is written into the task definition by the deploy workflow, not read from a config file. How a tagged release is cut from these versions is described in the root [README](../../README.md#deployment).

## Storage

Every upload is a presigned PUT from the browser straight to a bucket, so the
backend needs one — there is no filesystem backend to fall back on.
`STORAGE_BACKEND` is `b2` or `s3`, and anything else throws at boot. Locally
`.env.sample` sets `s3` and points it at the MinIO service in `compose.yml`,
which needs no account and no credentials. That service runs
[Silo](https://silo.pgsty.com/), the community-maintained fork of MinIO: MinIO no
longer publishes its open-source images, and Silo speaks the same API and reads
the same `MINIO_*` settings, so everything here still calls it MinIO.

Because the browser reaches MinIO at a different address than the backend does
(`localhost:9000` published, `minio:9000` on the compose network) and a presigned
URL is only valid for the host it was signed for, `S3_PUBLIC_ENDPOINT` says which
address to sign with. Production leaves it empty: one host serves both.

In deployed environments we're using Backblaze for our storage buckets.

We're uploading/downloading directly to the bucket using signed urls. In order for us to avoid CORS issues, we have to configure the buckets correctly.

Using the `b2` CLI, run the authorization command:

`b2 account authorize`

This will prompt for your credentials. Make sure you use the master key and not a specific bucket key as it won't work.

To confirm that it worked, list the buckets from the account.
`b2 ls`

Move to the b2 rules directory
`cd packages/send/backend/b2`

Update the rules
`b2 bucket update {YOUR_BUCKET_NAME} --cors-rules "$(<./rules.json)"`

Updating retention rules
`b2 bucket update {YOUR_BUCKET_NAME} --lifecycle-rule "$(<./retention.json)"`