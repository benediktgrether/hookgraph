#!/usr/bin/env node
// Claude Code hook: reads the hook event from stdin and forwards it to the hookgraph server.
// Never blocks Claude: short timeout, errors are swallowed, exit code is always 0.

const URL_BASE = process.env.HOOKGRAPH_URL || 'http://127.0.0.1:4747';

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => (raw += c));
process.stdin.on('end', async () => {
  try {
    const event = JSON.parse(raw || '{}');
    event._ts = Date.now();
    // truncate large tool responses
    if (event.tool_response !== undefined) {
      const s = typeof event.tool_response === 'string' ? event.tool_response : JSON.stringify(event.tool_response);
      event.tool_response = s.length > 4000 ? s.slice(0, 4000) + ' …[truncated]' : s;
    }
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 800);
    await fetch(URL_BASE + '/events', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(event),
      signal: ctrl.signal,
    }).catch(() => {});
    clearTimeout(t);
  } catch {
    /* dashboard not running or invalid JSON – ignore */
  }
  process.exit(0);
});
