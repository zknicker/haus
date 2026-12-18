---
name: review-strata
description: Independently review a completed Haus Nova, Haus Kit or Haus Gallery diff and its evidence before publication, or on request. Read-only. Skip implementation, architecture explanations and unrelated reviews.
---

# Review Strata

Use the goal, base revision, diff and proof commands supplied by the lead.
Read [Strata’s review criteria](../../../docs/internals/strata.md#checks-lint-and-review).
Stay read-only. Return the review directly to the lead.

Trace one changed action to its writer. Try to disprove the result with a relevant adverse
case such as reordered rows or a dismissed popover. Check that the evidence covers the
changed path on the claimed revision. For visual changes inspect both captures.
Distinguish Gallery fixtures, offscreen app behavior and attended checks.

Lead with reproducible findings, file locations and user impact. Separate untested risks
from observed failures. Name the largest safe simplification if one exists. If the evidence
supports the change, say what you checked and what remains unverified.
