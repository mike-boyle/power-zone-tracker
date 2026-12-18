import { parsePort, printServerUrls, serveFromDir } from './serverUtils';

const port = parsePort(4173);

Bun.serve({
  hostname: '0.0.0.0',
  port,
  async fetch(req) {
    const { pathname } = new URL(req.url);
    const target = pathname === '/' ? '/index.html' : pathname;
    const asset = await serveFromDir('dist', target);
    if (asset) return asset;
    return new Response('Not found', { status: 404 });
  },
});

printServerUrls('Bun preview server (dist/)', port);
