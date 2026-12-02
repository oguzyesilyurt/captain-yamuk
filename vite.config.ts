import { defineConfig, type Plugin } from 'vite';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

// GitHub Pages alt dizini. Workflow, repo adına göre BASE_PATH verir.
const base = process.env.BASE_PATH ?? '/captain-yamuk/';

function walk(dir: string): string[] {
  let out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out = out.concat(walk(p));
    else out.push(p);
  }
  return out;
}

/**
 * Build sırasında sw.js üretir: tüm bundle + public dosyaları precache listesine yazılır,
 * sürüm = içerik hash'i (içerik değişince SW güncellenir).
 */
function serviceWorker(): Plugin {
  let publicDir = '';
  let root = '';
  return {
    name: 'captain-yamuk-sw',
    apply: 'build',
    configResolved(c) {
      publicDir = c.publicDir;
      root = c.root;
    },
    generateBundle: {
      order: 'post', // index.html'in de bundle'da olması için
      handler(_opts, bundle) {
      const hash = createHash('sha256');
      const files: string[] = [];
      for (const [name, item] of Object.entries(bundle).sort(([a], [b]) => a.localeCompare(b))) {
        if (name.endsWith('.map')) continue;
        files.push(name);
        hash.update(name);
        hash.update(item.type === 'chunk' ? item.code : item.source);
      }
      for (const p of walk(publicDir).sort()) {
        const rel = relative(publicDir, p).split(sep).join('/');
        files.push(rel);
        hash.update(rel);
        hash.update(readFileSync(p));
      }
      const precache = ['./', ...files.filter((f) => f !== 'sw.js')];
      const template = readFileSync(resolve(root, 'build/sw-template.js'), 'utf8');
      hash.update(template);
      const source = template
        .replace('__VERSION__', hash.digest('hex').slice(0, 12))
        .replace('__PRECACHE__', JSON.stringify(precache));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
      },
    },
  };
}

export default defineConfig({
  base,
  plugins: [serviceWorker()],
  build: {
    target: 'es2020',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 900,
  },
  server: { host: true },
});
