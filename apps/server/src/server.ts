import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketServer } from 'ws';
import type { WebSocket } from 'ws';
import { snapshotSchema, bootstrapStatusSchema, defaultsSchema } from '@goat/shared';
import type { ViteDevServer } from 'vite';
import { GameStore } from './db/store.ts';
import { GameEngine } from './core/engine.ts';
import { MockProvider } from './providers/mock.ts';
import { TikfinityProvider } from './providers/tikfinity.ts';
import { coreRouter } from './api/core.ts';
import { sendSnapshot } from './sync.ts';

const projectRoot = new URL('../../../', import.meta.url);
const webRoot = new URL('apps/web/', projectRoot);
const routes = ['/', '/admin', '/game', '/overlay'];

function trustedRequest(request: IncomingMessage, port: number, requireOrigin = false): boolean {
  const hosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`]);
  const address = request.socket.remoteAddress;
  if (address !== '127.0.0.1' && address !== '::ffff:127.0.0.1' && address !== '::1') return false;
  if (!request.headers.host || !hosts.has(request.headers.host)) return false;
  const origin = request.headers.origin;
  if (origin !== undefined) return hosts.has(origin.replace(/^http:\/\//, '')) && origin.startsWith('http://');
  return !requireOrigin;
}

export async function startServer({ port = 3001, dev = false, serveWeb = true,
  fixtureMode = process.env['GOAT_TIKFINITY_FIXTURE'] === '1', tikfinityEndpoint = 'ws://127.0.0.1:21213/',
  databasePath = fileURLToPath(new URL('data/goat-tower-battle.sqlite', projectRoot)) } = {}) {
  if (process.versions.node.split('.')[0] !== '24') throw new Error('Node.js 24 is required.');
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Invalid local port.');
  if ((fixtureMode || tikfinityEndpoint !== 'ws://127.0.0.1:21213/') && databasePath !== ':memory:') throw new Error('Fixture/endpoint overrides require isolated in-memory database.');
  const defaults = defaultsSchema.parse(JSON.parse(await readFile(new URL('config/defaults.json', projectRoot), 'utf8')) as unknown);
  if (serveWeb && !dev) await readFile(new URL('dist/index.html', webRoot));
  const store = new GameStore(databasePath, defaults);
  const engine = new GameEngine(store, defaults);
  const mock = new MockProvider(engine);
  const provider = new TikfinityProvider(engine, { fixtures: fixtureMode, url: tikfinityEndpoint });
  const sqliteVersion = String(store.db.prepare('SELECT sqlite_version() AS version').get()?.['version']);
  const status = bootstrapStatusSchema.parse({
    application: 'goat-tower-battle', milestone: '04', status: 'ok',
    nodeVersion: process.versions.node, sqliteVersion, providerConnected: false,
  });

  const app = express();
  app.disable('x-powered-by');
  const server = createServer({ maxHeaderSize: 8 * 1024, requestTimeout: 10_000, headersTimeout: 10_000 }, app);
  server.timeout = 15_000;
  server.maxRequestsPerSocket = 100;
  server.maxConnections = 128;
  const currentPort = () => (server.address() as AddressInfo | null)?.port ?? port;
  let notify = () => {};
  app.use((req, res, next) => {
    const mutation = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);
    if (!trustedRequest(req, currentPort(), mutation)) {
      res.status(403).json({ error: 'Local requests only.' });
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.once('finish', () => notify());
    next();
  });
  app.get('/api/status', (_req, res) => { res.setHeader('Cache-Control', 'no-store'); res.json({ ...status, providerConnected: provider.state().socket === 'connected' }); });
  app.use('/api', coreRouter(engine, mock, provider));
  app.use('/api', (_req, res) => { res.status(404).json({ error: 'Endpoint not implemented.' }); });

  let vite: ViteDevServer | undefined;
  if (serveWeb && dev) {
    const { createServer: createViteServer } = await import('vite');
    try { vite = await createViteServer({
      configFile: fileURLToPath(new URL('vite.config.ts', webRoot)),
      appType: 'custom',
      server: { middlewareMode: true, ws: { server }, cors: false },
    }); } catch (error) { store.close(); throw error; }
    app.use(vite.middlewares);
    const devServer = vite;
    app.get(routes, async (req, res, next) => {
      try {
        const template = await readFile(new URL('index.html', webRoot), 'utf8');
        const html = await devServer.transformIndexHtml(req.originalUrl, template);
        res.type('html').send(html);
      } catch (error) { next(error); }
    });
  } else if (serveWeb) {
    const indexPath = fileURLToPath(new URL('dist/index.html', webRoot));
    await readFile(indexPath);
    app.use('/assets', express.static(fileURLToPath(new URL('dist/assets', webRoot)), { index: false, dotfiles: 'deny' }));
    app.get(routes, (_req, res) => { res.sendFile(indexPath); });
  }
  app.use((_req, res) => { res.status(404).json({ error: 'Not found.' }); });

  const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024, perMessageDeflate: false });
  const snapshot = () => {
    const state = engine.state();
    return JSON.stringify(snapshotSchema.parse({ type: 'game.snapshot', testMode: fixtureMode || state.source === 'mock', sessionId: state.sessionId,
      revision: state.revision, roundId: state.roundId, state, visual: store.settings().visual, audio: store.settings().audio }));
  };
  let publishedRevision = -1;
  notify = () => {
    provider.syncMode();
    if (publishedRevision === store.revision()) return;
    publishedRevision = store.revision();
    if (!wss.clients.size) return;
    const data = snapshot();
    for (const client of wss.clients) {
      sendSnapshot(client, data);
    }
  };
  const unsubscribePresentation = engine.onPresentation((event) => {
    // Ordered on the same socket: authoritative snapshot, then its cosmetic metadata.
    notify();
    const data = JSON.stringify(event);
    for (const client of wss.clients) sendSnapshot(client, data);
  });
  const alive = new WeakSet<WebSocket>();
  const heartbeat = setInterval(() => {
    for (const client of wss.clients) {
      if (!alive.has(client)) { client.terminate(); continue; }
      alive.delete(client); client.ping();
    }
  }, 30_000);
  heartbeat.unref();
  server.prependListener('upgrade', (req, socket, head) => {
    const fail = (code: number, text: string) => {
      socket.end(`HTTP/1.1 ${code} ${text}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
    };
    if (!trustedRequest(req, currentPort(), true)) { fail(403, 'Forbidden'); return; }
    // Vite owns its HMR socket after the same loopback and origin guard.
    if (dev && req.headers['sec-websocket-protocol'] === 'vite-hmr') return;
    if (req.url !== '/ws') { fail(404, 'Not Found'); return; }
    if (wss.clients.size >= 32) { fail(503, 'Service Unavailable'); return; }
    wss.handleUpgrade(req, socket, head, (client) => {
      client.on('error', () => { client.terminate(); });
      client.on('message', () => { client.close(1008, 'Bootstrap socket is read-only.'); });
      alive.add(client); client.on('pong', () => alive.add(client));
      client.send(snapshot());
    });
  });

  try {
    engine.tick();
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, '127.0.0.1', () => { server.off('error', reject); resolve(); });
    });
  } catch (error) {
    await vite?.close();
    wss.close();
    clearInterval(heartbeat);
    store.close();
    throw error;
  }

  // This clock advances finished rounds only; running rounds have no time limit.
  let autoNextFailed = false;
  const autoNext = setInterval(() => {
    try { if (engine.tick()) notify(); autoNextFailed = false; }
    catch { if (!autoNextFailed) console.error('Auto-next transaction failed; will retry.'); autoNextFailed = true; }
  }, 100);
  autoNext.unref();
  let closing: Promise<void> | undefined;
  return {
    address: server.address() as AddressInfo,
    close() {
      if (closing) return closing;
      closing = (async () => {
      unsubscribePresentation();
      provider.disconnect();
      clearInterval(autoNext);
      clearInterval(heartbeat);
      for (const client of wss.clients) client.terminate();
      await new Promise<void>((resolve) => { wss.close(() => resolve()); });
      await vite?.close();
      await new Promise<void>((resolve, reject) => {
        server.close((error) => { if (error) reject(error); else resolve(); });
        server.closeAllConnections();
      });
      try { await store.backup(); } finally { store.close(); }
      })();
      return closing;
    },
  };
}
