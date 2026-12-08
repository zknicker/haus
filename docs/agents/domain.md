---
summary: Where Haus keeps its domain vocabulary and decisions for engineering skills, and how to use them.
read_when:
  - using architecture, diagnosis, domain-modeling, or TDD skills in this repo
  - changing where Haus domain context or ADRs live
---

# Domain docs

Haus has one domain context: the glossary in `CONTEXT.md` at the repo root and the decisions in
`docs/adr/`. Read both for the area you are about to change.

- Name domain concepts in issue titles, proposals, hypotheses, and test names with the term
  `CONTEXT.md` defines. If a concept is missing, note the gap for a domain-modeling pass.
- If your output contradicts an ADR, say so explicitly instead of overriding the decision.
