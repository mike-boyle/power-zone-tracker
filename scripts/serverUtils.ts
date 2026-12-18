import { networkInterfaces } from 'node:os';
import { resolve, sep } from 'node:path';

export function parsePort(defaultPort: number): number {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if ((arg === '--port' || arg === '-p') && args[i + 1]) {
      const parsed = Number(args[i + 1]);
      if (Number.isInteger(parsed) && parsed > 0) return parsed;
    } else if (arg?.startsWith('--port=')) {
      const parsed = Number(arg.slice('--port='.length));
      if (Number.isInteger(parsed) && parsed > 0) return parsed;
    }
  }
  return defaultPort;
}

export function printServerUrls(label: string, port: number): void {
  console.log(`\n  ${label}`);
  console.log(`  Local:   http://localhost:${port}/`);
  for (const [name, addrs] of Object.entries(networkInterfaces())) {
    for (const addr of addrs ?? []) {
      if (addr.family === 'IPv4' && !addr.internal) {
        console.log(`  Network: http://${addr.address}:${port}/  (${name})`);
      }
    }
  }
  console.log();
}

export async function serveFromDir(dir: string, pathname: string): Promise<Response | null> {
  const root = resolve(dir);
  const rel = pathname.replace(/^\/+/, '');
  const full = resolve(root, rel);
  if (full !== root && !full.startsWith(root + sep)) return null;
  const file = Bun.file(full);
  if (await file.exists()) return new Response(file);
  return null;
}
