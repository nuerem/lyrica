import { defineConfig, type Connect, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Redirect `/` to the app's base path (`/lyrica/`) in dev & preview servers so
 * the sandbox/preview URL works at the root while production assets stay
 * correctly scoped for https://<user>.github.io/lyrica/.
 */
const redirect: Connect.NextHandleFunction = (req, _res, next) => {
  if (req.url === '/' || req.url === '') req.url = '/lyrica/';
  next();
};

const rootRedirect: Plugin = {
  name: 'lyrica-root-redirect',
  configureServer(server) {
    server.middlewares.use(redirect);
  },
  configurePreviewServer(server) {
    server.middlewares.use(redirect);
  },
};

export default defineConfig({
  base: '/lyrica/',
  plugins: [react(), rootRedirect],
  build: {
    target: 'es2018',
    outDir: 'dist',
  },
  server: { host: '0.0.0.0', port: 5173, allowedHosts: true },
  preview: { host: '0.0.0.0', port: 4173, allowedHosts: true },
});
