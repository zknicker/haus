# Haus Nova

Read [Strata](../../docs/internals/strata.md) and [the current sprint](PLAN.md) before changing this client.
Start from a named journey in [the inventory](parity/inventory.json). From this directory,
`./nova.sh check` checks native boundaries and `./nova.sh compare <journey>` runs an
[isolated comparison](parity/README.md). Keep test windows offscreen while someone is using the Mac.
Run `--foreground` checks only with explicit permission for desktop focus.
Comparisons start their own isolated Server. For the worktree Server, use
`bun run dev --headless` at the repo root to leave the desktop alone.
Use a fresh reviewer before publishing a sprint.
