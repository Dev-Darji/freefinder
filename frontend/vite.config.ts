import { defineConfig } from 'vite';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';
import { DEMO_SITES } from './src/features/demo/demoSites';

/**
 * Split rarely-changing vendor code into its own chunks so app deploys
 * do not invalidate the browser's cached copy of React / Router / Query / Zod.
 */
function vendorChunk(id: string): string | undefined {
  if (!id.includes('node_modules')) return undefined;
  if (/[\\/]node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom)[\\/]/.test(id)) {
    return 'vendor-react';
  }
  if (/[\\/]node_modules[\\/]@tanstack[\\/]/.test(id)) return 'vendor-query';
  if (/[\\/]node_modules[\\/]zod[\\/]/.test(id)) return 'vendor-zod';
  return undefined;
}

/**
 * WhatsApp builds link previews from the page's HTML without running JavaScript. Each sample
 * design gets its own page (dist/demo/<type>.html) with no title, description or icon, so a
 * message shows a plain link and never this app's name. The page sets its title when it opens.
 */
function samplePages(): Plugin {
  return {
    name: 'sample-pages',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const page = bundle['index.html'];
      if (page?.type !== 'asset') throw new Error('index.html is missing from the build.');
      const html = String(page.source);
      for (const [id, site] of Object.entries(DEMO_SITES)) {
        const source = html
          .replace(/<title>.*?<\/title>/s, '')
          .replace(/<meta\s+name="description"[^>]*>/, '')
          .replace(/<link rel="(manifest|apple-touch-icon)"[^>]*>/g, '')
          .replace(/<link rel="icon"[^>]*>/, '<link rel="icon" href="data:," />')
          .replace(/(<meta name="theme-color" content=")[^"]*/, `$1${site.dark}`)
          // The app's own start-up screen means nothing to a business owner.
          .replace(/<div id="app-splash"[\s\S]*?(?=<div id="root">)/, '');
        if (/FreeFinder/i.test(source)) throw new Error('Sample page still names the app.');
        this.emitFile({ type: 'asset', fileName: `demo/${id}.html`, source });
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), samplePages()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@lead-finder/shared': fileURLToPath(new URL('../shared/src/index.ts', import.meta.url)),
    },
  },
  build: {
    target: 'es2020',
    rollupOptions: {
      output: {
        manualChunks: vendorChunk,
      },
    },
  },
  server: {
    port: 5173,
    strictPort: false,
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
    },
  },
});
