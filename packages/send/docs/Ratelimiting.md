## Rate limiting

Some backend routes are rate limited per user. The counters live in Redis, so a user's limit is
the same across every backend instance. These routes are limited:

- token refresh
- authenticated container reads
- container and item mutations
- share-link creation, and the owner's share-link lookups
- upload creation

Sign-in and the public share-link and download routes are not limited. The
[design doc](../../../docs/design/rate-limiting-send-backend.md) has the exact list and the reasoning
behind it.

| Tier        | Default    | Override with                                |
| ----------- | ---------- | -------------------------------------------- |
| `auth`      | 10 / min   | `RL_AUTH_MAX`, `RL_AUTH_WINDOW_MS`           |
| `read`      | 100 / min  | `RL_READ_MAX`, `RL_READ_WINDOW_MS`           |
| `sensitive` | 30 / min   | `RL_SENSITIVE_MAX`, `RL_SENSITIVE_WINDOW_MS` |

The defaults are defined in `RATE_LIMITS` in `backend/src/config.ts`. To hit a limit quickly while
testing, set something like `RL_READ_MAX=3`. A request over the limit gets `429` with a
`Retry-After` header. The frontend's API client honours that header and retries the request once.

Redis is running locally on setup, so rate limiting is active locally. To turn this off, remove the REDIS_URL value in `compose.yml`. To inspect redis locally, you can run 

```
docker compose exec redis redis-cli
```
For info on what commands you can use with redis' cli, see this [guide](https://redis.io/docs/latest/commands/redis-8-12-commands/).
