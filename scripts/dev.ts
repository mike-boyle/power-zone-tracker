import { watch } from 'node:fs';
import { relative, resolve } from 'node:path';
import { parsePort, printServerUrls, serveFromDir } from './serverUtils';
import { createSolidPlugin } from './solidPlugin';

const port = parsePort(5173);
const solidPlugin = createSolidPlugin({ dev: true });
const reloadSnippet = `<script>new EventSource('/__reload').onmessage=()=>location.reload();</script>`;

interface BuiltAsset {
  body: string | ArrayBuffer;
  type: string;
}

const clients = new Set<ReadableStreamDefaultController<Uint8Array>>();
const encoder = new TextEncoder();
let assets = new Map<string, BuiltAsset>();
let buildError: string | null = null;

function artifactPathname(artifactPath: string): string {
  const normalized = artifactPath.replace(/\\/g, '/');
  if (normalized.startsWith('./')) return normalized.slice(1);
  if (normalized.startsWith('/')) return normalized;
  const rel = relative(resolve('.'), artifactPath).replace(/\\/g, '/');
  return '/' + rel.replace(/^\.\//, '');
}

async function rebuild(): Promise<void> {
  const start = performance.now();
  try {
    const result = await Bun.build({
      entrypoints: ['./index.html'],
      target: 'browser',
      sourcemap: 'inline',
      publicPath: '/',
      define: {
        'process.env.NODE_ENV': '"development"',
      },
      plugins: [solidPlugin],
    });

    if (!result.success) {
      buildError = result.logs.map((log) => String(log)).join('\n');
      console.error(buildError);
      return;
    }

    const next = new Map<string, BuiltAsset>();
    for (const output of result.outputs) {
      const path = artifactPathname(output.path);
      if (path === '/index.html') {
        const html = (await output.text()).replace('</body>', `${reloadSnippet}</body>`);
        next.set(path, { body: html, type: 'text/html; charset=utf-8' });
      } else {
        next.set(path, {
          body: await output.arrayBuffer(),
          type: output.type,
        });
      }
    }
    assets = next;
    buildError = null;
    console.log(`  rebuilt in ${Math.round(performance.now() - start)}ms`);
  } catch (error) {
    buildError = error instanceof Error ? (error.stack ?? error.message) : String(error);
    console.error(buildError);
  }
}

function notifyReload(): void {
  const payload = encoder.encode('data: reload\n\n');
  for (const client of clients) {
    try {
      client.enqueue(payload);
    } catch {
      clients.delete(client);
    }
  }
}

await rebuild();

let pending: ReturnType<typeof setTimeout> | undefined;
function scheduleRebuild(): void {
  clearTimeout(pending);
  pending = setTimeout(async () => {
    await rebuild();
    notifyReload();
  }, 40);
}

watch('src', { recursive: true }, scheduleRebuild);
watch('public', { recursive: true }, scheduleRebuild);
watch('index.html', scheduleRebuild);

function errorPage(message: string): Response {
  const escaped = message.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return new Response(
    `<!doctype html><meta charset="utf-8"><title>Build error</title>` +
      `<pre style="padding:16px;font:13px/1.5 monospace;white-space:pre-wrap">${escaped}</pre>${reloadSnippet}`,
    { status: 500, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
  );
}

Bun.serve({
  hostname: '0.0.0.0',
  port,
  idleTimeout: 255,
  async fetch(req) {
    const { pathname } = new URL(req.url);

    if (pathname === '/__reload') {
      let controller: ReadableStreamDefaultController<Uint8Array> | undefined;
      const stream = new ReadableStream<Uint8Array>({
        start(c) {
          controller = c;
          clients.add(c);
          c.enqueue(encoder.encode(': connected\n\n'));
        },
        cancel() {
          if (controller) clients.delete(controller);
        },
      });
      req.signal.addEventListener('abort', () => {
        if (controller) clients.delete(controller);
      });
      return new Response(stream, {
        headers: {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
        },
      });
    }

    const target = pathname === '/' ? '/index.html' : pathname;
    if (target === '/index.html' && buildError) return errorPage(buildError);

    const built = assets.get(target);
    if (built) {
      return new Response(built.body, {
        headers: { 'Content-Type': built.type, 'Cache-Control': 'no-store' },
      });
    }

    const staticAsset = await serveFromDir('public', pathname);
    if (staticAsset) return staticAsset;

    return new Response('Not found', { status: 404 });
  },
});

printServerUrls('Bun dev server', port);
