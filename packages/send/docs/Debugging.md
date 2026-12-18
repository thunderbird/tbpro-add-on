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

2. From the root, run `pnpm run dev:send`

3. Run your debug session. If you have multiple configs, make sure you run the one called `Docker: Attach to Node`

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
