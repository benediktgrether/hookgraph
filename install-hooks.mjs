#!/usr/bin/env node
// Adds the hookgraph hooks to ~/.claude/settings.json (or removes them with --uninstall).
// Existing hooks are kept; a backup is written first.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const HOOK = path.join(DIR, 'hook.mjs');
const SETTINGS = process.env.CLAUDE_SETTINGS || path.join(os.homedir(), '.claude', 'settings.json');
const MARK = 'hookgraph';
const uninstall = process.argv.includes('--uninstall');

const TOOL_EVENTS = ['PreToolUse', 'PostToolUse', 'PostToolUseFailure'];
const OTHER_EVENTS = [
  'SessionStart', 'UserPromptSubmit', 'Stop', 'SubagentStart', 'SubagentStop',
  'Notification', 'PreCompact', 'SessionEnd',
];

const command = `node "${HOOK}" # ${MARK}`;

let settings = {};
if (fs.existsSync(SETTINGS)) {
  const txt = fs.readFileSync(SETTINGS, 'utf8');
  try {
    settings = txt.trim() ? JSON.parse(txt) : {};
  } catch {
    console.error(`✗ ${SETTINGS} is not valid JSON – please fix it first.`);
    process.exit(1);
  }
  fs.copyFileSync(SETTINGS, SETTINGS + '.bak-' + Date.now());
} else {
  fs.mkdirSync(path.dirname(SETTINGS), { recursive: true });
}

settings.hooks = settings.hooks || {};

// remove our own entries first (makes installing idempotent)
for (const [evt, groups] of Object.entries(settings.hooks)) {
  if (!Array.isArray(groups)) continue;
  const cleaned = groups
    .map((g) => ({ ...g, hooks: (g.hooks || []).filter((h) => !String(h.command || '').includes(MARK)) }))
    .filter((g) => g.hooks.length > 0);
  if (cleaned.length) settings.hooks[evt] = cleaned;
  else delete settings.hooks[evt];
}

if (!uninstall) {
  const entry = { type: 'command', command, timeout: 5 };
  for (const evt of TOOL_EVENTS) {
    (settings.hooks[evt] ||= []).push({ matcher: '*', hooks: [entry] });
  }
  for (const evt of OTHER_EVENTS) {
    (settings.hooks[evt] ||= []).push({ hooks: [entry] });
  }
}
if (Object.keys(settings.hooks).length === 0) delete settings.hooks;

fs.writeFileSync(SETTINGS, JSON.stringify(settings, null, 2) + '\n');
console.log(uninstall
  ? `✓ hookgraph hooks removed from ${SETTINGS}.`
  : `✓ hookgraph hooks added to ${SETTINGS}.\n  New Claude Code sessions will now show up in the dashboard.`);
