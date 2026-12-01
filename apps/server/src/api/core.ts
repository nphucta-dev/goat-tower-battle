import express from 'express';
import type { ErrorRequestHandler } from 'express';
import { confirmationSchema, emptyCommandSchema, pageSchema, providerMapSchema, providerSourceSchema, ZodError } from '@goat/shared';
import type { GameEngine } from '../core/engine.ts';
import { CoreError } from '../core/errors.ts';
import type { MockProvider } from '../providers/mock.ts';
import type { TikfinityProvider } from '../providers/tikfinity.ts';

export function coreRouter(engine: GameEngine, mock: MockProvider, provider: TikfinityProvider) {
  const router = express.Router();
  router.use((_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });
  router.use((req, res, next) => {
    if (['POST', 'PATCH'].includes(req.method) && !req.is('application/json')) { res.status(415).json({ error: 'JSON content type required.' }); return; }
    next();
  });
  router.use('/config/import', express.json({ limit: 1024 * 1024, strict: true, inflate: false }));
  router.use(express.json({ limit: 16 * 1024, strict: true, inflate: false }));
  router.get('/state', (_req, res) => { res.json(engine.state()); });
  router.get('/provider', (_req, res) => { res.json(provider.state()); });
  router.get('/provider/stats', (_req, res) => { res.json(provider.stats()); });
  router.get('/provider/unmapped', (req, res) => { const page = pageSchema.parse(req.query); res.json(provider.unmapped(page.limit, page.offset)); });
  router.post('/provider/connect', (req, res) => { res.json(provider.connect(req.body as unknown)); });
  router.post('/provider/disconnect', (req, res) => { emptyCommandSchema.parse(req.body as unknown); res.json(provider.disconnect()); });
  router.post('/provider/source', (req, res) => {
    const input = providerSourceSchema.parse(req.body as unknown);
    engine.saveSettings({ provider: input.source }); provider.syncMode(); res.json(provider.state());
  });
  router.post('/provider/map', (req, res) => {
    const input = providerMapSchema.parse(req.body as unknown);
    res.json(engine.updateRule(input.ruleId, { giftId: input.giftId }));
  });
  router.get('/settings', (_req, res) => { res.json(engine.store.settings()); });
  router.patch('/settings', (req, res) => { res.json(engine.saveSettings(req.body as unknown)); });
  router.get('/rules', (_req, res) => { res.json(engine.store.rules()); });
  router.post('/rules', (req, res) => { res.status(201).json(engine.addRule(req.body as unknown)); });
  router.post('/rules/restore', (req, res) => { res.json(engine.restoreRules(confirmationSchema.parse(req.body as unknown).confirm)); });
  router.patch('/rules/:id', (req, res) => { res.json(engine.updateRule(String(req.params['id']), req.body as unknown)); });
  router.delete('/rules/:id', (req, res) => { engine.deleteRule(String(req.params['id'])); res.sendStatus(204); });
  router.post('/round/start', (req, res) => { emptyCommandSchema.parse(req.body as unknown); res.json(engine.start()); });
  for (const command of ['pause', 'resume', 'stop'] as const) {
    router.post(`/round/${command}`, (req, res) => { emptyCommandSchema.parse(req.body as unknown); res.json(engine.command(command)); });
  }
  router.post('/round/reset', (req, res) => { res.json(engine.reset(confirmationSchema.parse(req.body as unknown).confirm)); });
  router.post('/mock/event', (req, res) => { res.json(mock.emit(req.body as unknown)); });
  for (const [path, table] of [['events', 'event_ledger'], ['rounds', 'rounds'], ['audit', 'audit_log']] as const) {
    router.get(`/${path}`, (req, res) => { res.json(engine.store.history(table, pageSchema.parse(req.query))); });
  }
  router.get('/stats', (_req, res) => { const live = engine.stats('tikfinity'); res.json({ mock: engine.stats('mock'),
    tikfinity: !provider.incomeComplete() ? { ...live, coinTotal: null, estimatedNetVnd: null } : live, fixtureMode: provider.fixtures }); });
  router.get('/config/export', (_req, res) => { res.json(engine.exportConfig()); });
  router.post('/config/import', (req, res) => { res.json(engine.importConfig(req.body as unknown)); });
  const errors: ErrorRequestHandler = (error: unknown, _req, res, _next) => {
    void _next; // Express recognizes error middleware by its four parameters.
    if (error instanceof ZodError) { res.status(400).json({ error: 'Invalid input.', issues: error.issues.map(({ path, code, message }) => ({ path, code, message })) }); return; }
    if (error instanceof CoreError) { res.status(error.status).json({ error: error.message }); return; }
    const type = error !== null && typeof error === 'object' && 'type' in error ? error.type : undefined;
    if (type === 'entity.too.large') { res.status(413).json({ error: 'Payload exceeds the endpoint limit.' }); return; }
    if (type === 'entity.parse.failed') { res.status(400).json({ error: 'Malformed JSON.' }); return; }
    if (type === 'encoding.unsupported' || type === 'charset.unsupported') { res.status(415).json({ error: 'Unsupported encoding.' }); return; }
    res.status(500).json({ error: 'Operation failed; transaction was not committed.' });
  };
  router.use(errors);
  return router;
}
