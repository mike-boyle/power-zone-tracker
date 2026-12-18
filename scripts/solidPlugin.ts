import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { transformAsync } from '@babel/core';
import type { BunPlugin } from 'bun';

const publicDir = resolve('public');

export function createSolidPlugin(options: { dev?: boolean } = {}): BunPlugin {
  const cache = new Map<string, { mtimeMs: number; code: string }>();

  return {
    name: 'solid-jsx',
    setup(build) {
      // Keep links to public/ assets (manifest, icons) unhashed and relative so
      // public/sw.js and GitHub Pages sub-path hosting resolve them directly.
      build.onResolve({ filter: /^\.\/[^/]+$/ }, (args) => {
        if (args.importer.endsWith('.html') && existsSync(resolve(publicDir, args.path.slice(2)))) {
          return { path: args.path, external: true };
        }
        return undefined;
      });

      build.onLoad({ filter: /\.tsx$/ }, async (args) => {
        const { mtimeMs } = statSync(args.path);
        const cached = cache.get(args.path);
        if (cached && cached.mtimeMs === mtimeMs) {
          return { contents: cached.code, loader: 'js' };
        }

        const source = await Bun.file(args.path).text();
        const result = await transformAsync(source, {
          filename: args.path,
          babelrc: false,
          configFile: false,
          sourceMaps: options.dev ? 'inline' : false,
          presets: [
            '@babel/preset-typescript',
            ['babel-preset-solid', { generate: 'dom', hydratable: false }],
          ],
        });
        const code = result?.code ?? '';
        cache.set(args.path, { mtimeMs, code });
        return { contents: code, loader: 'js' };
      });
    },
  };
}
