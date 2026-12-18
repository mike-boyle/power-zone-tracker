import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, extname, resolve } from 'node:path';
import type { BunPlugin } from 'bun';
import { createSolidPlugin } from './solidPlugin';

const start = performance.now();

rmSync('dist', { recursive: true, force: true });

// Bun's CSS bundler base64-inlines url() fonts under 128 kB; emit .woff2 files
// separately so browsers only fetch the unicode subsets they need.
const emittedFonts: string[] = [];
const fontFilesPlugin: BunPlugin = {
  name: 'font-files',
  setup(build) {
    build.onResolve({ filter: /\.woff2$/ }, (args) => {
      const sourcePath = resolve(args.resolveDir, args.path);
      const bytes = readFileSync(sourcePath);
      const hash = Bun.hash(bytes).toString(36).slice(0, 8);
      const ext = extname(sourcePath);
      const stem = basename(sourcePath, ext);
      const filename = `${stem}-${hash}${ext}`;
      mkdirSync('dist/assets', { recursive: true });
      writeFileSync(`dist/assets/${filename}`, bytes);
      emittedFonts.push(`dist/assets/${filename} (${(bytes.length / 1024).toFixed(2)} kB)`);
      return { path: `./assets/${filename}`, external: true };
    });
  },
};

const result = await Bun.build({
  entrypoints: ['./index.html'],
  outdir: './dist',
  target: 'browser',
  minify: true,
  publicPath: './',
  define: {
    'process.env.NODE_ENV': '"production"',
  },
  plugins: [createSolidPlugin(), fontFilesPlugin],
});

if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}

cpSync('public', 'dist', { recursive: true });

const elapsed = Math.round(performance.now() - start);
for (const output of result.outputs) {
  const sizeKb = (output.size / 1024).toFixed(2);
  console.log(`  ${output.path}  ${sizeKb} kB`);
}
for (const font of emittedFonts) console.log(`  ${font}`);
console.log(`✓ built in ${elapsed}ms`);
