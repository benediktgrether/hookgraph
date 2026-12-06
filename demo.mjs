#!/usr/bin/env node
// Replays a realistic Claude Code session so you can see the dashboard without a real one.
// Usage: npm run demo   (faster: node demo.mjs --fast)

const URL_BASE = process.env.HOOKGRAPH_URL || 'http://127.0.0.1:4747';
const SPEED = process.argv.includes('--fast') ? 0.15 : 1;
const session_id = 'demo-' + Math.random().toString(36).slice(2, 10);
const cwd = '/home/dev/projects/todo-app';
let n = 0;
const id = () => 'toolu_demo_' + (++n);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms * SPEED));

async function send(ev) {
  await fetch(URL_BASE + '/events', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ session_id, cwd, _ts: Date.now(), ...ev }),
  });
}

async function tool(name, input, { ms = 500, agent, fail = false, response = 'ok' } = {}) {
  const tool_use_id = id();
  const extra = agent ? { agent_id: agent.id, agent_type: agent.type } : {};
  await send({ hook_event_name: 'PreToolUse', tool_name: name, tool_input: input, tool_use_id, ...extra });
  await sleep(ms);
  await send({
    hook_event_name: fail ? 'PostToolUseFailure' : 'PostToolUse',
    tool_name: name, tool_input: input, tool_use_id, tool_response: response,
    ...(fail ? { error: response } : {}), ...extra,
  });
}

async function agentRun(type, description, steps) {
  const tool_use_id = id();
  const agent = { id: 'agent_' + type.toLowerCase() + '_' + n, type };
  await send({ hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_use_id,
    tool_input: { subagent_type: type, description, prompt: description + ' – be thorough.' } });
  await sleep(150);
  await send({ hook_event_name: 'SubagentStart', agent_id: agent.id, agent_type: type });
  return { tool_use_id, agent, run: (async () => {
    for (const [name, input, opts] of steps) await tool(name, input, { ...opts, agent });
    await send({ hook_event_name: 'SubagentStop', agent_id: agent.id, agent_type: type });
    await sleep(100);
    await send({ hook_event_name: 'PostToolUse', tool_name: 'Agent', tool_use_id,
      tool_input: { subagent_type: type, description }, tool_response: `${type}: report done.` });
  })() };
}

async function main() {
  console.log(`Demo session ${session_id} starting …`);
  await send({ hook_event_name: 'SessionStart', source: 'startup' });
  await sleep(600);

  await send({ hook_event_name: 'UserPromptSubmit',
    prompt: 'Add dark mode to the todo app: toggle in the header, remember the setting, with tests.' });
  await sleep(700);

  await tool('Skill', { skill: 'frontend-design' }, { ms: 400, response: 'Skill loaded' });
  await tool('Read', { file_path: `${cwd}/src/App.tsx` }, { ms: 300 });
  await tool('Read', { file_path: `${cwd}/src/components/Header.tsx` }, { ms: 300 });
  await tool('Grep', { pattern: 'localStorage' }, { ms: 400 });

  // two subagents in parallel
  const a = await agentRun('Explore', 'Find existing styles and colors', [
    ['Glob', { pattern: 'src/**/*.css' }, { ms: 500 }],
    ['Read', { file_path: `${cwd}/src/styles/theme.css` }, { ms: 600 }],
    ['Read', { file_path: `${cwd}/src/styles/base.css` }, { ms: 500 }],
    ['Grep', { pattern: 'color:' }, { ms: 700 }],
  ]);
  const b = await agentRun('Plan', 'Plan the theme switch', [
    ['Read', { file_path: `${cwd}/src/hooks/useSettings.ts` }, { ms: 900 }],
    ['Bash', { command: 'npm ls react' }, { ms: 1200 }],
  ]);
  await Promise.all([a.run, b.run]);
  await sleep(500);

  await tool('Skill', { skill: 'webapp-testing' }, { ms: 400, response: 'Skill loaded' });
  await tool('Write', { file_path: `${cwd}/src/hooks/useTheme.ts` }, { ms: 600 });
  await tool('Edit', { file_path: `${cwd}/src/components/Header.tsx` }, { ms: 400 });
  await tool('Edit', { file_path: `${cwd}/src/styles/theme.css` }, { ms: 500 });
  await tool('Edit', { file_path: `${cwd}/src/App.tsx` }, { ms: 400 });
  await tool('Bash', { command: 'npm test -- theme' }, { ms: 1500, fail: true,
    response: 'FAIL  src/hooks/useTheme.test.ts > remembers preference after reload' });
  await tool('Edit', { file_path: `${cwd}/src/hooks/useTheme.ts` }, { ms: 500 });
  await tool('Bash', { command: 'npm test -- theme' }, { ms: 1400, response: 'PASS  8 tests' });

  await send({ hook_event_name: 'Notification', message: 'Claude needs your permission to use github' });
  await sleep(1500);
  await tool('mcp__github__create_pull_request', { title: 'Dark Mode', base: 'main', head: 'feature/dark-mode' }, { ms: 700 });
  await sleep(400);
  await send({ hook_event_name: 'Stop' });
  await sleep(1200);

  await send({ hook_event_name: 'UserPromptSubmit', prompt: 'Add a dark mode section to the README.' });
  await sleep(500);
  await tool('Read', { file_path: `${cwd}/README.md` }, { ms: 300 });
  await tool('Edit', { file_path: `${cwd}/README.md` }, { ms: 800 });
  await send({ hook_event_name: 'Stop' });

  console.log('Demo finished.');
}

main().catch((e) => {
  console.error('Could not reach hookgraph – is `npm start` running?\n', e.message);
  process.exit(1);
});
