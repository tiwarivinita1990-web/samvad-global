#!/usr/bin/env node
/**
 * Samvad Global — Lightweight Static Preview Server
 * Serves dist/ locally (default port 4176). Never interferes with ports 4173-4175, 8000, 8001.
 */

import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.resolve(__dirname, '..', 'dist');
const PORT = Number.parseInt(process.env.PORT || '4176', 10);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp'
};

async function resolveTarget(urlPath) {
  let cleanPath = decodeURIComponent(urlPath.split('?')[0] || '/');
  if (cleanPath === '/samvad-global' || cleanPath.startsWith('/samvad-global/')) {
    cleanPath = cleanPath.slice('/samvad-global'.length) || '/';
  }
  const normalized = path.posix.normalize(cleanPath).replace(/^(\.\.(\/|\\|$))+/, '');
  let fsPath = path.join(DIST_DIR, normalized);

  try {
    const stat = await fs.stat(fsPath);
    if (stat.isDirectory()) {
      fsPath = path.join(fsPath, 'index.html');
      await fs.stat(fsPath);
      return fsPath;
    }
    return fsPath;
  } catch {
    if (!path.extname(fsPath)) {
      const idx = path.join(fsPath, 'index.html');
      try {
        await fs.stat(idx);
        return idx;
      } catch {
        // Fall through to 404
      }
    }
    return null;
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const filePath = await resolveTarget(req.url || '/');
    if (!filePath) {
      const notFoundPath = path.join(DIST_DIR, '404.html');
      try {
        const body404 = await fs.readFile(notFoundPath);
        res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(req.method === 'HEAD' ? undefined : body404);
      } catch {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('404 Not Found');
      }
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const data = await fs.readFile(filePath);
    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': 'no-cache'
    });
    res.end(req.method === 'HEAD' ? undefined : data);
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(`Internal server error: ${err.message}`);
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Samvad Global dev server listening at http://127.0.0.1:${PORT}/`);
});

function shutdown() {
  server.close(() => process.exit(0));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
