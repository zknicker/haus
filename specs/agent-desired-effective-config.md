---
summary: Agent desired and effective configuration. The Server owns the desired runtime, model, and effort, validated against the model catalog without substitution; each dispatched run records the effective configuration; the App shows pending, applied, or degraded.
read_when:
  - changing Agent creation, `agent.configure`, or desired and effective execution config
  - changing the model catalog an Agent's model is validated against
  - changing Computer inventory reports
---

# Agent desired and effective configuration

The Server owns an Agent's **desired** runtime, model, and reasoning effort. Each dispatched run
records the **effective** configuration. The two are never conflated.

## Contract

- **Validation without substitution.** Creation and `agent.configure` validate the desired runtime,
  model, and effort against the model catalog (`AgentModelCatalog` in
  `apps/server/src/server-agents/agent-model-catalog.ts`). In production that is the runner's
  reported inventory, so an Agent can pick only a model Haus offers. A missing runtime, model, or
  effort fails closed; the Server never substitutes another. Before the runner reports, the request
  is refused.
- **Who.** Only a Server Owner or Admin configures an Agent. `agent.configure` takes no Machine;
  `agent.setMachine` changes the Machine ([Drive folder](drive-folder.md#when-the-machine-changes)).
- **Offline edits.** Desired configuration saves while a Machine is offline. It applies at the next
  dispatched run; a change during a run applies at the following run. A model change resets the
  session ([Runtime drivers](runtime-drivers.md#pinning-and-reset)).
- **Effective state.** The runner launches each run on the configuration the Server froze onto it,
  and dispatch records that runtime, model, and effort as the Agent's effective state. Computer
  reports carry no Agent state.
- **Display.** The App shows `pending` until a dispatched run matches the desired configuration,
  `applied` when it matches and nothing is missing, and `degraded` while required local resources
  are missing (`effective_missing`), listed and never substituted.

## Storage

- `agents.desired_runtime_id`, `desired_model_id`, and `desired_reasoning_effort`, with
  `effective_runtime_id`, `effective_model_id`, `effective_reasoning_effort`, `effective_missing`,
  and `effective_reported_at` (`apps/server/src/postgres/schema/agents.ts`). A check keeps Machine
  assignment and desired runtime and model all-or-nothing.
- `computers.reported_inventory` holds a Computer's last sanitized runtime and model catalog,
  replaced wholesale on each report. It carries ids and labels only, never credentials.
  `computer.list` exposes it to Owners and Admins.
