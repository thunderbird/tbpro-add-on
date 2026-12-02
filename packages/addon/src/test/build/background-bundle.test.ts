// @vitest-environment node
/**
 * Bug 2099513: on the first start after a Thunderbird update, Gecko waits for
 * the background page's DOMContentLoaded, i.e. for background.mjs's whole
 * static import graph. These checks keep that graph to the small entry.
 * Builds the background into a temp dir, or checks BACKGROUND_DIST_DIR.
 */
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
// @ts-expect-error vite's types need moduleResolution "bundler" (as in sharedViteConfig.ts).
import { build, loadConfigFromFile, parseAst } from 'vite';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createFakeThunderbirdHost } from '../integration/fakeThunderbirdHost';

const ADDON_ROOT = resolve(__dirname, '../../..');
const ENTRY_MAX_BYTES = 20 * 1024;
// About 10% over the app graph's size when this check was added (~750 KB).
const APP_GRAPH_MAX_BYTES = 830 * 1024;
const EXPECTED_LISTENERS = [
  'webRequest.onBeforeSendHeaders',
  'cloudFile.onFileUpload',
  'cloudFile.onFileUploadAbort',
  'runtime.onMessage',
  'runtime.onInstalled',
  'windows.onRemoved',
  'storage.onChanged',
  'AccountHub.onAccountAdded',
  'thundermailTelemetry.onChanged',
];

let dir: string;
let ownDir: string | undefined;

// What merge.yml ships: the sourceMappingURL lines are stripped.
function shipped(file: string): string {
  return readFileSync(join(dir, file), 'utf8')
    .split('\n')
    .filter((line) => !/^\s*(\/\/|\/\*)# sourceMappingURL=/.test(line))
    .join('\n');
}

// ESTree nodes, read loosely.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Node = { type: string; start: number; end: number; [k: string]: any };

function staticImports(program: { body: Node[] }): string[] {
  return program.body
    .filter(
      (n) =>
        (n.type === 'ImportDeclaration' ||
          n.type === 'ExportNamedDeclaration' ||
          n.type === 'ExportAllDeclaration') &&
        n.source
    )
    .map((n) => n.source.value as string);
}

function walk(node: unknown, visit: (n: Node) => void) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) return node.forEach((n) => walk(n, visit));
  const n = node as Node;
  if (typeof n.type === 'string') visit(n);
  for (const value of Object.values(n)) walk(value, visit);
}

function staticGraphBytes(entry: string): number {
  const seen = new Set<string>();
  const queue = [entry];
  let total = 0;
  while (queue.length) {
    const file = queue.shift()!;
    if (seen.has(file)) continue;
    seen.add(file);
    const code = shipped(file);
    total += Buffer.byteLength(code);
    queue.push(
      ...staticImports(parseAst(code)).map((s) => s.replace('./', ''))
    );
  }
  return total;
}

beforeAll(async () => {
  if (process.env.BACKGROUND_DIST_DIR) {
    dir = resolve(process.env.BACKGROUND_DIST_DIR);
    return;
  }
  ownDir = dir = mkdtempSync(join(tmpdir(), 'addon-background-'));
  const loaded = await loadConfigFromFile(
    { command: 'build', mode: 'production' },
    resolve(ADDON_ROOT, 'vite.config.background.js'),
    ADDON_ROOT
  );
  const config = loaded!.config;
  // No Sentry release or source-map upload from a test run.
  const plugins = (config.plugins as unknown[])
    .flat(Infinity as 1)
    .filter(
      (p) =>
        !String((p as { name?: string } | null)?.name ?? '').startsWith(
          'sentry'
        )
    );
  await build({
    ...config,
    configFile: false,
    root: ADDON_ROOT,
    logLevel: 'error',
    plugins,
    build: { ...config.build, outDir: dir, emptyOutDir: true },
  });
}, 180_000);

afterAll(() => {
  if (ownDir) rmSync(ownDir, { recursive: true, force: true });
});

describe('background.mjs (the page Gecko waits on)', () => {
  it('has no static imports and no top-level await, and stays small', () => {
    const code = shipped('background.mjs');
    const program = parseAst(code);
    expect(staticImports(program)).toEqual([]);
    const topLevelAwait = program.body.some(
      (n: Node) =>
        (n.type === 'ExpressionStatement' &&
          n.expression.type === 'AwaitExpression') ||
        (n.type === 'ForOfStatement' && n.await) ||
        (n.type === 'VariableDeclaration' &&
          n.declarations.some((d: Node) => d.init?.type === 'AwaitExpression'))
    );
    expect(topLevelAwait).toBe(false);
    expect(Buffer.byteLength(code)).toBeLessThan(ENTRY_MAX_BYTES);
  });

  it('registers every listener before it requests the app chunk, within 50 ms', () => {
    const code = shipped('background.mjs');
    const program = parseAst(code);
    const order: string[] = staticImports(program).map((s) => `import ${s}`);

    const browser =
      createFakeThunderbirdHost().createContext('background').browser;
    const options: Record<string, unknown[]> = {};
    for (const path of EXPECTED_LISTENERS) {
      const [ns, event] = path.split('.');
      const original = browser[ns][event].addListener;
      browser[ns][event].addListener = (...args: unknown[]) => {
        order.push(path);
        options[path] = args.slice(1);
        return original(...args);
      };
    }

    // Run the module body as a function: dynamic import() is recorded, and
    // the export/import statements (none, if the first check passes) are cut.
    const cuts: Array<[number, number, string]> = [];
    walk(program, (n) => {
      if (n.type === 'ImportExpression') {
        cuts.push([n.start, n.start + 'import'.length, '__import']);
      } else if (
        program.body.includes(n) &&
        /^(Import|Export(Named|All))Declaration$/.test(n.type) &&
        !n.declaration
      ) {
        cuts.push([n.start, n.end, '']);
      }
    });
    let body = code;
    for (const [start, end, text] of cuts.sort((a, b) => b[0] - a[0])) {
      body = body.slice(0, start) + text + body.slice(end);
    }
    const __import = (specifier: string) => {
      order.push(`import ${specifier}`);
      return new Promise(() => {});
    };
    const quiet = { ...console, info: vi.fn(), warn: vi.fn(), error: vi.fn() };

    const started = performance.now();
    new Function('browser', '__import', 'console', body)(
      browser,
      __import,
      quiet
    );
    const elapsed = performance.now() - started;

    const firstImport = order.findIndex((e) => e.startsWith('import '));
    expect(firstImport).toBeGreaterThan(-1);
    expect(order.slice(0, firstImport).sort()).toEqual(
      [...EXPECTED_LISTENERS].sort()
    );
    expect(options['webRequest.onBeforeSendHeaders']).toEqual([
      { urls: ['https://*.backblazeb2.com/*'] },
      ['blocking', 'requestHeaders'],
    ]);
    expect(elapsed).toBeLessThan(50);
  });
});

describe('background app chunk', () => {
  it(`keeps its static graph under ${APP_GRAPH_MAX_BYTES} bytes`, () => {
    expect(statSync(join(dir, 'background-app.mjs')).isFile()).toBe(true);
    expect(staticGraphBytes('background-app.mjs')).toBeLessThan(
      APP_GRAPH_MAX_BYTES
    );
  });
});
