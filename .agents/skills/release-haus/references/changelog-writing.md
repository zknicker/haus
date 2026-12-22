# Changelog writing

Write what people receive, not the work behind it. Start from
`bun run release:collect-changelog-context`.

**Include** new capabilities, fixed behavior, breaking changes, removals, security fixes and required
updates. **Leave out** tests, refactors, docs, dependency bumps and release mechanics, unless someone
using Haus would notice. Several commits for one outcome are one bullet.

**Versions**, judged separately for each target: major for an incompatible change, minor for a new
capability, patch for fixes. When Haus Agent publishes, name its version beside the behavior change.

**Write** in the existing dated format. Start each bullet with the product noun, then the result.

- Good: "Haus for iPhone keeps the composer visible while the keyboard opens."
- Weak: "Enhanced task handling with various improvements."

Leave out filenames, commit hashes and PR numbers. Use only measured numbers. Mention migrations only
when the reader must act.

**Before you finish**, compare with recent entries and cut anything already announced, vague
("improved", "streamlined") or promotional. If nothing notable changed, say the small thing that did.
