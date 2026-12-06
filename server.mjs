#!/usr/bin/env node
// Zero-dependency server: receives hook events, stores them
// and streams them live to the dashboard via Server-Sent Events.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4747);
const HOST = process.env.HOST || '127.0.0.1';
const LOG = path.join(DIR, 'data', 'events.jsonl');
const MAX_EVENTS = 20000;

fs.mkdirSync(path.dirname(LOG), { recursive: true });

// load stored events so the history survives restarts
let events = [];
if (fs.existsSync(LOG)) {
  for (const line of fs.readFileSync(LOG, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try { events.push(JSON.parse(line)); } catch {}
  }
  events = events.slice(-MAX_EVENTS);
}
let seq = events.reduce((m, e) => Math.max(m, e._seq || 0), 0);
const clients = new Set();

function broadcast(obj) {
  const msg = `data: ${JSON.stringify(obj)}\n\n`;
  for (const res of clients) res.write(msg);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let b = '';
    req.on('data', (c) => {
      b += c;
      if (b.length > 5_000_000) req.destroy();
    });
    req.on('end', () => resolve(b));
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  if (req.method === 'POST' && url.pathname === '/events') {
    try {
      const ev = JSON.parse(await readBody(req));
      ev._seq = ++seq;
      ev._ts = ev._ts || Date.now();
      events.push(ev);
      if (events.length > MAX_EVENTS) events = events.slice(-MAX_EVENTS);
      fs.appendFile(LOG, JSON.stringify(ev) + '\n', () => {});
      broadcast({ type: 'event', event: ev });
      res.writeHead(204).end();
    } catch {
      res.writeHead(400).end('bad json');
    }
    return;
  }

  if (req.method === 'GET' && url.pathname === '/events') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(events));
    return;
  }

  if (req.method === 'DELETE' && url.pathname === '/events') {
    events = [];
    fs.writeFileSync(LOG, '');
    broadcast({ type: 'reset' });
    res.writeHead(204).end();
    return;
  }

  if (req.method === 'GET' && url.pathname === '/stream') {
    res.writeHead(200, {
      'content-type': 'text/event-stream',
      'cache-control': 'no-cache',
      connection: 'keep-alive',
    });
    res.write(`data: ${JSON.stringify({ type: 'hello' })}\n\n`);
    clients.add(res);
    const ping = setInterval(() => res.write(': ping\n\n'), 20000);
    req.on('close', () => {
      clearInterval(ping);
      clients.delete(res);
    });
    return;
  }

  if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    fs.createReadStream(path.join(DIR, 'public', 'index.html')).pipe(res);
    return;
  }

  res.writeHead(404).end('not found');
});

server.listen(PORT, HOST, () => {
  console.log(`\n  hookgraph running at  http://localhost:${PORT}\n`);
  console.log(`  ${events.length} stored events loaded. Press Ctrl+C to stop.\n`);
});
