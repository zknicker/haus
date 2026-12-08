# Specs

This tree holds normative Haus product contracts: who may do what, ordering and delivery
guarantees, invariants, and failure semantics. The Server owns shared collaboration state and
authorization, the runner owns each Agent's loop, a Computer owns a machine's tool invocations,
and the App consumes Server contracts and never connects to a Computer.

Write specs in present tense with the nouns in `CONTEXT.md`. Point to the owning schema or module
instead of restating it, put mechanically checkable rules in lint or tests, and delete superseded
designs instead of keeping them as alternatives. When a spec and the code disagree, the code wins:
fix the spec. Cross-boundary first-party types belong in `packages/haus-api`.

Every spec carries `summary` and `read_when` frontmatter. Run `bun run docs:list` to find the one
that matches your work, and see `docs/adr/` for the decisions behind them.
