## Troubleshooting Send

Sometimes npm packages get screwed you come back to the project after a while. You can have a clean run by running.

All of these run from the **repo root** — `compose.yml` lives there, not in `packages/send`.

```sh
lerna clean
docker compose down -v
docker compose down -v --rmi local
pnpm i
lerna run bootstrap   # host-side backend deps + prisma client
pnpm run dev:send     # regenerates the backend's .docker-build build context itself
```

If you're having any issues with docker (ex: no memory left, or volumes do not contain expected files), prune docker and rebuild containers from scratch:

```sh
docker compose down -v
docker compose down -v --rmi local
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
