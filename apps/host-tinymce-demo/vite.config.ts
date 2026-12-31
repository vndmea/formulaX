import { copyFileSync, createReadStream, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

const vendorRoot = 'vendor/tinymce/';
const assets = [
  'tinymce.min.js',
  'themes/silver/theme.min.js',
  'icons/default/icons.min.js',
  'models/dom/model.min.js',
  'skins/ui/oxide/skin.min.css',
  'skins/ui/oxide/content.min.css',
  'skins/ui/oxide/content.inline.min.css',
  'skins/ui/oxide/skin.shadowdom.min.css',
  'skins/content/default/content.min.css',
  'license.md',
  'notices.txt',
];

function localTinyMceAssets(): Plugin {
  const require = createRequire(import.meta.url);
  const vendor = dirname(require.resolve('tinymce/package.json'));
  return {
    name: 'formulax-demo-tinymce-assets',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const pathname = new URL(request.url ?? '/', 'http://127.0.0.1').pathname;
        const prefix = server.config.base + vendorRoot;
        if (!pathname.startsWith(prefix)) return next();
        const asset = pathname.slice(prefix.length);
        if (!assets.includes(asset)) return next();
        response.setHeader('Content-Type', asset.endsWith('.css') ? 'text/css'
          : asset.endsWith('.js') ? 'text/javascript' : 'text/plain; charset=utf-8');
        createReadStream(join(vendor, asset)).pipe(response);
      });
    },
    writeBundle({ dir }) {
      if (!dir) return;
      for (const asset of assets) {
        const target = join(dir, vendorRoot, asset);
        mkdirSync(dirname(target), { recursive: true });
        copyFileSync(join(vendor, asset), target);
      }
    },
  };
}

export default defineConfig({
  publicDir: fileURLToPath(new URL('../../packages/formula-fonts/fonts/', import.meta.url)),
  plugins: [localTinyMceAssets()],
  server: { host: '127.0.0.1', port: 4278, strictPort: true },
});
