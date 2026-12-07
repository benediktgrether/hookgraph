# hookgraph

**Watch Claude Code think – live, as a flow diagram.**

hookgraph turns [Claude Code hooks](https://docs.anthropic.com/en/docs/claude-code/hooks) into a live node graph in your browser:

**Session → Prompt → Skill → Subagent → Tool calls**

![hookgraph screenshot](docs/screenshot.png)

- Running steps pulse, and edges into them flow while they run
- **See at a glance when Claude is done:** the finished branch lights up green in a wave, the header switches between *working*, *done* and *waiting for you*, and the tab title and favicon follow along
- Toast on finish or when Claude waits for you, plus optional desktop notifications (🔔 Notify)
- Finished prompts fade and collapse automatically; older ones fold into one “N earlier prompts” node. Use `+`/`−` on any node to expand or collapse
- ✓ done, ✕ failed, orange dot = Claude is waiting for you (permission prompt)
- Repeated tools are grouped (`Read ×3`)
- Click a node for details: input, result, duration, agent ID
- Turn off “Tool calls” to see only prompts, skills and agents (with `+8` counters)
- Multiple sessions side by side; history survives restarts (`data/events.jsonl`)
- **Zero dependencies** – no `npm install`, just Node 18+

## Quick start

```bash
git clone https://github.com/benediktgrether/hookgraph.git
cd hookgraph

npm start                # → http://localhost:4747
npm run demo             # in a second terminal: replay a sample session
```

## Connect Claude Code

```bash
npm run install-hooks    # adds the hooks to ~/.claude/settings.json (a backup is written first)
```

Existing hooks are kept. Remove them again with `npm run uninstall-hooks`.

Start a new Claude Code session (CLI or IDE) and it appears in the sidebar right away.

> The hook path is absolute. If you move the folder, run `npm run install-hooks` again.

## How it works

```
Claude Code ──hook──▶ hook.mjs ──POST──▶ server.mjs ──SSE──▶ browser (public/index.html)
```

| File | Purpose |
|---|---|
| `hook.mjs` | Called by Claude Code on every event and forwards it to the server. It never blocks Claude: 0.8 s timeout and always exit 0. If hookgraph isn't running, you won't notice. |
| `server.mjs` | Receives events, stores them and streams them to the browser. |
| `public/index.html` | The dashboard: SVG canvas, tree layout, pan & zoom. |
| `install-hooks.mjs` | Adds or removes the hooks. |
| `demo.mjs` | Replays a sample session. |

Hook events used: `SessionStart`, `UserPromptSubmit`, `PreToolUse`, `PostToolUse`, `PostToolUseFailure`,
`SubagentStart`, `SubagentStop`, `Notification`, `Stop`, `PreCompact`, `SessionEnd`.

## How events become a graph

- **Skill**: a call to the `Skill` tool. Everything after it hangs under that skill until the next skill or prompt.
- **Subagent**: a call to the `Agent`/`Task` tool. Tool calls inside a subagent are matched by `agent_id`. If your Claude Code version doesn't send one, they go to the most recently started running agent, which isn't always exact when several agents run in parallel.
- **MCP**: tools named `mcp__server__tool`.

## Configuration

| Variable | Default | |
|---|---|---|
| `PORT` | `4747` | Server port |
| `HOST` | `127.0.0.1` | Server bind address |
| `HOOKGRAPH_URL` | `http://127.0.0.1:4747` | Where the hook sends events |
| `CLAUDE_SETTINGS` | `~/.claude/settings.json` | Settings file used by `install-hooks` |

## Privacy

The server only listens on `127.0.0.1` by default. Stored events contain your prompts and tool inputs and outputs, so keep `data/` out of version control (it's in `.gitignore`).

## License

MIT
