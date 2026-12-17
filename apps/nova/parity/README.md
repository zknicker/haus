# Desktop parity

[The inventory](inventory.json) groups Electron journeys by [sprint](../PLAN.md).
Each `reference` starts at the repository root. It points to existing behavior
or the product contract. Add a row when you find a missing desktop journey.

- `uncovered` means there is no cross-client check yet.
- `candidate` means the journey has a driver. Only a fresh run can show parity.

From the repository root run `apps/nova/nova.sh compare chat.all` with the Mac toolchain,
the installed website dependencies, Chrome and PostgreSQL 16. This builds Nova, typechecks
the [driver](../../website/e2e/nova/chat.spec.ts) and starts the existing disposable E2E stack.

1. Nova opens `#all`, subscribes and finishes its first read. Only then can Electron send.
2. Nova reads Electron’s unique text in the visible transcript and sends a second marker
   through the native composer. Electron must receive the reply before reload.
3. Relaunch Nova and reload Electron. Compare visible text, message IDs and order against
   PostgreSQL. Count both markers across every chat to catch duplicates or a wrong recipient.

Open the printed `apps/nova/.build/parity/<run-id>/` directory. `result.json` records the
outcome, Server rows and Electron IDs. `nova.json` records the visible native rows after
relaunch. Inspect `nova-dark.png` from the live exchange, then `nova.png` and `electron.png`
after recovery. Nova captures composite the Metal scene and native controls. Electron uses
a renderer screenshot. The earlier `ready` file only signals subscription readiness.
Use [Strata’s evidence rules](../../../docs/internals/strata.md#what-counts-as-parity).
