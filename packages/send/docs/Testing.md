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

For details on how to run the E2E tests please see the [E2E Tests README](../e2e/README.md).
