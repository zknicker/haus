---
summary: Triage label vocabulary for agent-skill work in Haus Issues.
read_when:
  - using the triage skill in this repo
  - configuring Haus Issue labels for agent-skill workflows
---

# Triage labels

The triage skills use five roles. Haus Issues use the same strings as labels, set with
`haus issue update <code> --labels <names>`. Tasks carry no labels.

| Label | Meaning |
| --- | --- |
| `needs-triage` | A maintainer needs to evaluate the Issue. |
| `needs-info` | Waiting on the reporter for more information. |
| `ready-for-agent` | Fully specified and ready for an agent. |
| `ready-for-human` | Needs a human to implement it. |
| `wontfix` | Will not be done. |
