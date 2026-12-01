// Local synthetic fixture server only. Never connects to TikTok or sends chat/gifts upstream.
import { WebSocketServer } from 'ws';
import console from 'node:console';
import process from 'node:process';
import { setInterval, clearInterval } from 'node:timers';
import { fixtureGift } from '../tests/fixtures/tikfinity.ts';
const server = new WebSocketServer({ host: '127.0.0.1', port: 21213, perMessageDeflate: false });
let sequence = 0;
server.on('listening', () => console.log('FIXTURE ONLY — ws://127.0.0.1:21213/ — NOT TikTok LIVE. Requires GOAT_TIKFINITY_FIXTURE=1 and memory DB.'));
server.on('error', () => { console.error('Cannot bind fixture port21213. Do not stop real TikFinity to replace it silently.'); process.exitCode = 1; });
server.on('connection', (client) => {
  const timer = setInterval(() => {
    if (client.readyState !== 1) return;
    client.send(JSON.stringify(fixtureGift(`fixture-single-${++sequence}`, { giftType: 0, repeatEnd: true })));
  }, 2000);
  client.on('close', () => clearInterval(timer)); client.on('error', () => client.terminate());
});
const stop = () => { for (const c of server.clients) c.terminate(); server.close(); };
process.once('SIGINT', stop); process.once('SIGTERM', stop);
