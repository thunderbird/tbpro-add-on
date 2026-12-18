## Thunderbird Send

Thunderbird Send is an end-to-end encrypted file sharing solution, allowing you to safely encrypt, password-protect and send files through our [website](https://send.tb.pro/) or from inside Thunderbird Desktop, where it ships as part of the built-in Thundermail add-on (built from [`packages/addon`](../addon/README.md)).

Send is part of [Thundermail](https://thundermail.com/) — or feel free to follow the guide below to run a local or self-hosted version for yourself!

### Stack Overview
| Component               | Technology   |
| ------------------------ | ------------------- |
| Cloud Storage | [MinIO fork](https://silo.pgsty.com/)(dev) / [Blackblaze B2](https://www.backblaze.com/apidocs) (prod)|
| Database | [PostgreSQL](https://www.postgresql.org/)|
| Backend | [Express.js](https://expressjs.com/) (TypeScript)|
| Frontend| [Vue.js](https://vuejs.org/) (Typescript) |
| Rate limiting| [Redis](https://redis.io/docs/latest/)|

## Getting started

We have a detailed getting started guide in [our wiki](https://github.com/thunderbird/send-suite/wiki)

## Development

### Prerequisites

- [Node.js](https://nodejs.org/en/download/) 22.11 or newer. 
- [pnpm](https://pnpm.io/installation) 12.16.1 or newer. 
- [Docker](https://www.docker.com/get-started/) with Compose v2 (Docker Desktop, OrbStack, Colima, …).
- [mise](https://mise.jdx.dev/) 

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
| `localhost:9229`         | Node debugger ([see below](#vscode-debugger-for-the-backend)) |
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

#### Internal service-to-service endpoints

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

#### Rate limiting

Some backend routes are rate limited per user. The counters live in Redis, so a user's limit is
the same across every backend instance. These routes are limited:

- token refresh
- authenticated container reads
- container and item mutations
- share-link creation, and the owner's share-link lookups
- upload creation

Sign-in and the public share-link and download routes are not limited. The
[design doc](../../docs/design/rate-limiting-send-backend.md) has the exact list and the reasoning
behind it.

| Tier        | Default    | Override with                                |
| ----------- | ---------- | -------------------------------------------- |
| `auth`      | 10 / min   | `RL_AUTH_MAX`, `RL_AUTH_WINDOW_MS`           |
| `read`      | 100 / min  | `RL_READ_MAX`, `RL_READ_WINDOW_MS`           |
| `sensitive` | 30 / min   | `RL_SENSITIVE_MAX`, `RL_SENSITIVE_WINDOW_MS` |

The defaults are defined in `RATE_LIMITS` in `backend/src/config.ts`. To hit a limit quickly while
testing, set something like `RL_READ_MAX=3`. A request over the limit gets `429` with a
`Retry-After` header. The frontend's API client honours that header and retries the request once.

Redis is running locally on setup. To inspect redis locally, you can run 

```
docker compose exec redis redis-cli
```
For info on what commands you can use with redis' cli, see this [guide](https://redis.io/docs/latest/commands/redis-8-12-commands/).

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

### Using the webapp

1. Make sure your browser trusts the self-signed certificate at `https://localhost:8088/`.

    To add an exception by hand in Firefox, open Settings → `Privacy & Security`. Under `Certificates`, click `View Certificates…`, then:
      1. Click on Servers tab
      2. Click on "Add Exception"
      3. Add https://localhost:8088
      4. Click "Get Certificate"
      5. Click "Confirm Security Exception"

2. Then, you can open `http://localhost:5173/login`
3. You can register a new account or use one of the seeded users. Seeded users use the password, DB_SEEDED_USER_PASSWORD, defined in the `.env.sample`, so you can set your own in your `.env` file. Accounts that you can use:

    | Email | Tier|
    |-------|-----|
    | free@example.com| Free|
    | pro@example.com| Pro|
    |emphemeral@example.com | Emphemeral| 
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

## Debugging

### VSCode debugger for the backend

You can use VSCode's debugger for the backend. The dev container already starts node with
`--inspect=0.0.0.0:9229` (the `debug` script in `backend/package.json`, run by `scripts/entry.sh`),
and `compose.yml` publishes that port, so all that is left is attaching.

1. Add this to your `.vscode/launch.json`. The paths assume you opened the repo root in VSCode;
   if you opened `packages/send` instead, shorten `localRoot` to `${workspaceFolder}/backend`.

```
{
  "version": "0.2.0",
  "configurations": [
    {
      "type": "node",
      "request": "attach",
      "port": 9229,
      "restart": true,
      "localRoot": "${workspaceFolder}/packages/send/backend",
      "name": "Docker: Attach to Node",
      "remoteRoot": "/app"
    },
  ]
}

```

3. From the root, run `pnpm run dev:send`

4. Run your debug session. If you have multiple configs, make sure you run the one called `Docker: Attach to Node`

### VSCode debugger for the frontend

1. Run this command `code packages/send/frontend` (from the repo root) to open a session on the frontend package.

2. Add this to your `.vscode/launch.json` file:

```
{
  "version": "0.2.0",
  "configurations": [
    {
      "name": "Launch",
      "type": "chrome",
      "request": "launch",
      "url": "http://localhost:5173/send",
      "skipFiles": [
        "<node_internals>/**",
        "${workspaceFolder}/node_modules/**/*.js"
      ],
      "enableContentValidation": false,
      "webRoot": "${workspaceFolder}/src",
      "pathMapping": { "url": "/src/", "path": "${webRoot}/" }
    }
  ]
}

```

3. Start a new debugging session. This will open a new chrome window that is connected to your VSCode session. Now you can add breakpoints and do all sorts of magic.

## Testing

### Backend tests

`pnpm test` from `packages/send/backend`.

One suite needs a bucket to talk to. `src/test/storage/presigned-roundtrip.test.ts`
covers the path production takes for a file — a presigned PUT, a size read back,
a presigned GET, a delete — so it moves real bytes over HTTP rather than
stubbing the S3 client. `docker compose up` already starts that bucket — it is the
MinIO service the dev stack itself uploads to, so there is no separate step.

It holds nothing but test objects and costs nothing to start, so the suite
requires it rather than skipping when it is missing, and says so if nothing
answers. The connection settings are the compose service's own and are built into
the suite as defaults, so an existing checkout needs no `.env` change. If another
worktree is already using port 9000, start the stack with `SEND_MINIO_PORT=9010`
and set `TEST_MINIO_ENDPOINT=http://localhost:9010` and
`S3_PUBLIC_ENDPOINT=http://localhost:9010` in `packages/send/backend/.env`.

### Dev-stack tooling

`scripts/test-dev-send.sh`, from the repo root, covers `dev-send.sh`: which `.env` files it creates,
that it leaves an existing one alone, and that a second run still starts the stack. It runs against
a throwaway fixture tree with a stub `docker`, so it starts no containers and takes about a second.

### E2E testing

For details on how to run the E2E tests please see the [E2E Tests README](e2e/README.md).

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

### Troubleshooting Send

Sometimes npm packages get screwed you come back to the project after a while. You can have a clean run by running.

All of these run from the **repo root** — `compose.yml` lives there, not in `packages/send`.

```sh
lerna clean
docker compose down -v
docker system prune -a --volumes
pnpm i
lerna run bootstrap   # host-side backend deps + prisma client
pnpm run dev:send     # regenerates the backend's .docker-build build context itself
```

If you're having any issues with docker (ex: no memory left, or volumes do not contain expected files), prune docker and rebuild containers from scratch:

```sh
docker compose down -v
docker system prune -a --volumes
lerna run bootstrap
docker compose build --no-cache
```

Then run

```sh
docker compose up -d
```

Everything should run well now

When you're done with the project, you can run:

```sh
docker compose down -v
```

This stops and removes the containers and networks, and also the named volumes listed under
`volumes:` in `compose.yml` (the database, Redis data and the dev
certificate). Built images are kept. Without `-v`, the volumes are kept and your data is still
there the next time you start the stack.
