import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import express from 'express';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

function reactPageRoutes() {
  const routes = new Set(['/qr.html', '/admin', '/admin/', '/admin/setup', '/admin/dashboard']);
  return {
    name: 'react-page-routes',
    configureServer(server) {
      server.middlewares.use('/images', express.static(path.join(projectRoot, 'public', 'images')));
      server.middlewares.use('/fonts', express.static(path.join(projectRoot, 'public', 'fonts')));
      server.middlewares.use('/seed/photos', express.static(path.join(projectRoot, 'seed', 'photos'), { index: false }));
      server.middlewares.use((request, _response, next) => {
        const pathname = new URL(request.url || '/', 'http://localhost').pathname;
        if (routes.has(pathname)) request.url = '/index.html';
        next();
      });
    },
  };
}

export default defineConfig({
  base: process.env.GITHUB_PAGES === 'true' ? '/decoration-1/' : '/',
  plugins: [reactPageRoutes(), react()],
  publicDir: false,
  build: { outDir: 'dist', emptyOutDir: true },
  server: {
    proxy: {
      '/api': 'http://localhost:3000',
      '/photos': 'http://localhost:3000',
      '/admin': 'http://localhost:3000',
    },
  },
});
