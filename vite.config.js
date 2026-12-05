import { defineConfig } from 'vite';
import stylex from '@stylexjs/unplugin';

export default defineConfig({
  // In dev, the plugin injects /virtual:stylex.css plus an HMR runtime into
  // index.html. In builds, it appends the compiled StyleX CSS to the CSS asset.
  plugins: [stylex.vite()],
  optimizeDeps: {
    // Workaround: with Vite 8, @stylexjs/unplugin's dev transform calls this.load()
    // on imports, which deadlocks while Vite holds requests until the dep crawl
    // ends. StyleX modules then never load in `npm run dev`.
    holdUntilCrawlEnd: false,
  },
  // three.js alone is ~530 kB minified; it is already split into its own lazy chunk.
  build: { chunkSizeWarningLimit: 600 },
});
