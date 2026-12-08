---
status: accepted
summary: Effect is an implementation tool for process lifecycle ownership inside Haus Server and Haus Computer, never a product, wire, or domain boundary. `@haus/effect` owns only the shared Promise settlement, logging, telemetry, and test-clock policy.
read_when:
  - adding or changing Effect code
  - changing Server or Computer process runtime ownership
  - adding recurring work, scoped resources, or Effect-to-Promise seams
  - adding telemetry spans, metrics, or trace propagation
---

# ADR 0025: Effect Supports Lifecycle Ownership

## Context

Server and Computer own concurrent and recurring work: reconnect backoff, schedules, heartbeat
deadlines, subprocess supervision, and resources whose release must survive failure and
interruption. Hand-rolled timers and detached Promises got those wrong.

## Decision

Effect is an implementation tool inside Haus Server and Haus Computer. It does not define
product packages, wire contracts, or domain ownership. The App, `@haus/api`, and product packages
stay Effect-free.

- Haus Server owns one managed Effect runtime per application, and Haus Computer one per
  attachment daemon. Domain modules receive it through their existing options objects.
- `@haus/effect` owns only shared integration policy: the Effect-to-Promise settlement contract,
  logger configuration, OpenTelemetry runtime and redaction, and the virtual-time test runtime.
  It is the only place that turns an Effect `Exit` into a Promise result.
- Expected failures cross Promise seams with their identity intact. Defects cross as Effect's
  native `FiberFailure` with the full `Cause`. There is no parallel failure class.
- Recurring work uses Effect clocks, scopes, and schedules. Tests use `TestClock`.
- Recoverable background failures log an operation name and a safe classification, never a
  foreign error message. No configured OTLP endpoint means no telemetry network I/O.

**Boundary test.** Use Effect when Server or Computer owns concurrent work, recurring work,
cancellation, retry policy, or a resource whose release must survive interruption. Keep a direct
Promise or `try`/`finally` for a narrow adapter to a foreign API or one finite lexical cleanup.
Each exception still handles failure explicitly.

## Consequences

- `bun run effect:migration-check`, run by `bun run lint`, fails on static `Effect.run*` calls and
  custom `Cause` settlement in production Server and Computer source.
- `@haus/effect` is a closed integration module, not a utility collection. If Server and Computer
  stop sharing these policies, the package goes.
