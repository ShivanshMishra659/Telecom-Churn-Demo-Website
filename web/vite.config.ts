import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const PROD_CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self' http://127.0.0.1:5001 http://localhost:5001 https:; base-uri 'self'; form-action 'self';";

export default defineConfig(({ command }) => ({
  // Relative base works on GitHub Pages project subpaths, custom domains, and localhost
  base: './',
  plugins: [
    react(),
    {
      name: 'inject-prod-csp',
      transformIndexHtml(html) {
        if (command !== 'build') return html;
        return html.replace(
          '<meta name="referrer" content="strict-origin-when-cross-origin" />',
          `<meta name="referrer" content="strict-origin-when-cross-origin" />\n    <meta http-equiv="Content-Security-Policy" content="${PROD_CSP}" />`
        );
      },
    },
  ],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:5001',
        changeOrigin: true,
      },
    },
  },
}));
