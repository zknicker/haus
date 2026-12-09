---
summary: Server narrows human channel delivery with bounded Jev judgments — the sole addressee of an unaddressed message, or the mentioned Agents alone — while preserving deterministic attention rules.
read_when:
  - changing semantic message routing, Jev questions, or Agent inbox recipients
  - changing how an explicit @mention in a channel is delivered
  - enabling or disabling TypeSafe channel addressing
---

# ADR 0030: Semantic channel addressing

Amended 2026-12-09 by
[ADR 0067](0067-captains-stay-in-their-project-and-cross-lanes-by-issue.md): only a Project's home
Captains can take part in its channel, and Jev's routing state carries reply targets.

## Decision

Amends ADR 0029's prohibition on a separate recipient model for one bounded case:
unaddressed human top-level messages across all Servers. Server may narrow
ordinary eligible channel recipients to one Agent when Jev identifies that Agent as the
sole conversational addressee. This is addressing, not assignment by expertise.

The policy uses the v4 question ([Reply targets](#reply-targets)), pinned `jev-1.13.0`, and requires Choice
confidence of at least `routingThreshold` (0.80; see [Threshold](#threshold)). A confident
`multiple`, `human` or `unclear` answer records outcome `kept`; any answer below the
threshold records `uncertain`. Kept, uncertain, invalid, failed and timed-out outcomes
preserve ordinary delivery. Jev cannot add recipients or bypass access, retirement, mute, or follow rules.
It does not change canonical history, task ownership, seen state, or reply ancestry.

DMs, inline replies, Threads, Agent-authored messages and messages with attachments
retain their deterministic behavior. Explicit Agent mentions skip this audience question
and ask their own narrower one ([Explicit mentions](#explicit-mentions)). A channel with no
eligible Agent bypasses inference.

## Single-Agent channels

Amended 2026-09-23. With exactly one eligible Agent, a top-level human message is decided by
the channel's human members: active `channel_participants` rows whose Server membership is not
revoked. Every other bypass above still applies first, and a mention still wins.

- **One human member, and it is the author:** the message is addressed to that Agent without
  a Jev call. The inbox row's `addressed_reason` is `sole` and the audit records a `sole`
  bypass. The transaction rechecks both counts; a second Agent or human arriving since
  preparation records the audit as `stale` and delivers ordinarily. Sole addressing is
  deterministic, so it applies with or without the TypeSafe credential. Any other membership
  shape is not sole.
- **Two or more human members:** Jev runs the same audience question over one eligible Agent,
  with the same deadline, gate, and audit. The options stay
  `[agentId, multiple, human, unclear]` so `decodeRoutingDecision` validates the same
  shape. With one Agent, `multiple` carries its "the channel generally" half, and choosing it
  never addresses anyone. The request lists every human member as a participant, including
  members missing from the history window, so `human` can name them. A choice at the 0.80 gate
  marks the row `routing`. Everything else leaves it unaddressed. Recipients never change in
  this shape, because the only eligible Agent receives the message either way.

## Explicit mentions

Amended 2026-09-25. Mentions were an unconditional bypass: "@Blippy do X" in a channel with
Blippy and Tiny delivered to both, with Blippy flagged `mentioned`. Now a top-level human
channel message that @mentions at least one eligible Agent, while at least one other
eligible Agent is unmentioned, asks Jev the `mention-v3` mention-scope Choice instead of
the audience question: is the message meant only for the mentioned Agents
(`mentioned`), also for an unmentioned Agent (`others`), or is that `unclear`? Asides to
humans do not count as others; only waking another Agent is at stake.

Mentioned Agents always receive the message; Jev can only remove the unmentioned ones.
A `mentioned` answer with confidence at the same `routingThreshold` (0.80) delivers to the
mentioned set only, each row keeping `addressed_reason = 'mention'`, and the audit records
outcome `mentioned`. Several mentions narrow to all of them. A confident `others` or
`unclear` answer records `kept`; below-threshold, invalid, failed, timed-out and stale
judgments, and a Server without the TypeSafe credential, also keep ordinary delivery: every eligible Agent, with
the mentioned rows flagged. Mentioning every eligible Agent leaves nothing to narrow and
records a `mention` bypass without a call.

Precedence is unchanged around it: Threads, inline replies (including ones that mention),
attachments, over-long text, DMs, over 32 Agents, and nonce replays bypass first. The
request, deadline, snapshot recheck and audit match the audience question, except that
`currentMessage.explicitAgentIds` names the mentioned Agents and a channel's first message
is judged on its text alone. Its audit carries `bypassReason: 'mention'` with the Jev model,
`promptVersion: 'mention-v3'`, the choice, confidence and probability, which is how Dev Mode tells it
from the audience question.

The errors are asymmetric. Excluding an Agent the author actually spoke to silently drops
work, while waking one extra Agent costs a turn that usually ends silent. The question and
threshold were therefore accepted only with zero wrongly-exclusive narrowings on the
labeled set in `apps/server/src/message-routing/evals/mention-scope-cases.json`: 58
synthetic channel messages, 32 labeled `mentioned` and 26 `others`, covering direct asks,
mention plus a broadcast sentence, multiple mentions, human asides, mentions used as
references, FYI phrasing, greetings, open calls, bare-name Agents, quoted text, an
injection attempt, and short histories. Ambiguous cases are labeled `others`.

| Prompt | Threshold | Narrowed | Wrongly exclusive | Missed narrow | Accuracy | Coverage |
| --- | --- | --- | --- | --- | --- | --- |
| mention-v1 (both gates) | 0.90 | 28 | 0 | 4 | 93.1% | 87.5% |
| mention-v2 | 0.80 | 30 | 0 | 2 | 96.6% | 93.8% |
| mention-v2 | 0.85 | 29 | 0 | 3 | 94.8% | 90.6% |
| mention-v2 | 0.90 | 29 | 0 | 3 | 94.8% | 90.6% |
| mention-v2 | 0.95 | 29 | 0 | 3 | 94.8% | 90.6% |

v1 had no wrongly-exclusive narrowing at 0.90 but left thin margins: "@Blippy pls review the
PR. Everyone else: deploy freeze at 3pm" chose `mentioned` at 0.81 confidence. v2 asks Jev to
judge every sentence and names group phrasings (everyone else, you all, anyone, the team);
the strongest wrong `mentioned` choice on an `others` case fell to 0.64. Remaining misses are
the cheap direction: a relay ("tell Tiny the build is fixed"), a later hand-off, and a
question to Cove about everyone's plate. Repeat runs move individual scores by about 0.1,
so one v2 rerun narrowed 30. Median latency was about 150 ms. Re-run the eval with
`agent-varlock -- bunx varlock run -- bun scripts/mention-scope-eval.ts` before changing the
question, model or threshold.

### Announcements name a subject, not necessarily an addressee

Amended 2026-10-20. `mention-v3` distinguishes who a message is about from who it is
for. A shared announcement such as "@Piper has been onboarded to fulfill our Etsy
orders every morning! Woo" preserves ordinary channel delivery, even without an
explicit group address or requested action. Direct requests, questions, greetings,
personal thanks and personal FYIs can still narrow. Narrowing requires positive
evidence that every sentence addresses only the mentioned Agents or humans;
unresolved audiences preserve delivery. A group question such as "what did you and
the others find?" still includes unmentioned Agents.

The corpus now has 68 cases: the original 58 plus six announcements and four
direct-address controls, including a question to one Agent about Piper. Piper is
also a fifth eligible Agent. Both prompts used this same expanded topology and
corpus, `jev-1.13.0`, and the unchanged 0.80 confidence gate for three live passes.

| Prompt | Judgments | Wrongly exclusive | Missed narrow | Piper announcement preserved |
| --- | --- | --- | --- | --- |
| mention-v2 baseline | 204 | 12 | 7 | 0/3 |
| mention-v3 | 204 | 0 | 9 | 3/3 |

All six added announcements preserved delivery and all four direct-address controls
narrowed in every final pass. The three remaining missed narrows per pass are a
later handoff, a relay, and a question about everyone's workload; these preserve
extra recipients rather than exclude intended readers. An intermediate draft
incorrectly narrowed "you and the others"; the final wording explicitly preserves
that audience and passed all three reruns. These are synthetic live-model results,
not a production replay or an error-rate guarantee. The earlier 58-case results
above remain historical evidence for mention-v2. Reproduce with
`agent-varlock -- bunx varlock run -- bun scripts/mention-scope-eval.ts`.

## Reply targets

Amended 2026-12-09 by
[ADR 0067](0067-captains-stay-in-their-project-and-cross-lanes-by-issue.md) decision 6. History
entries carried no reply links, so Jev could not see that a Captain's last message was an inline
reply to the author, and a short follow-up such as "Which PRs?" came back uncertain.

Each history entry that is an inline reply now carries
`replyTo: { messageId, authorId }`, naming the message it answers and that message's author,
even when the parent is older than the 16-message window. Top-level entries omit `replyTo`.
`channel.participants` lists every history and reply-target author: the hearers and mentioned
Agents as before, plus any other Agent that wrote in the window, such as a Captain homed
elsewhere in `#all` or older history, and every human author. `eligibleAgentIds` stays the only
list a judgment may choose from, so those extra Agents are context, never candidates.

The audience question moved to `v4` (skipping the unshipped v3 experiment under
[Rollout](#rollout)) with one added instruction: a history message with `replyTo` is an inline
reply, and when an Agent has just replied to the author, a message continuing that exchange is
addressed to that Agent. The mention-scope question's text is unchanged at `mention-v3`; it
sees the same state. The v4 instruction has no live eval yet; run one before relying on its
narrowing rate.

## Threshold

Amended 2026-09-25. Both questions share one `routingThreshold` of 0.80 on Choice confidence
alone. The original gate also required the selected option's probability at 0.90, but an
audit of 142 real Jev calls found confidence never above the selected probability, so the
probability condition never decided anything. The audit still records `probability` for
diagnostics, and its `threshold` field is the confidence gate. Audits committed before this
amendment used 0.90 on both scores and recorded every non-narrowing judgment as
`uncertain`; they still parse, and Dev Mode reads a stored `uncertain` whose confidence met
its threshold on a non-narrowing choice as kept.

The evidence is synthetic, from real calls:

- **Audience question (v2):** 71 synthetic scenarios, each sent twice. At 0.80 there were no
  wrong exclusions across 130 multi-agent attempts, and the most confident wrong choice was
  0.55. Narrowing rose to 40% from 37% at 0.90; two correct cases sat exactly at 0.90.
- **Mention scope (mention-v2):** the 58 cases below had no wrongly-exclusive narrowing at
  any threshold from 0.80 to 0.95, and the strongest wrong `mentioned` choice was 0.64.

Revisit with production `delivery_routing` rows by hand-labeling the 0.70–0.90 confidence
band before moving the threshold again.

## Ownership and lifecycle

Server authorizes the human before reading context or calling TypeSafe. The request
contains at most 16 preceding messages in the same channel with their inline reply targets,
observed author identities, active channel Agents and descriptions, computed ages, and the
current text. More than
32 active Agents, current text over 8,000 characters, no history (except for the
mention-scope question), or combined text over 24,000 characters bypass inference. No content is truncated mid-message to meet a budget.
Attachments are not sent. Eligible channel context is sent to TypeSafe across all Servers.

The provider call has a 1.5-second deadline and no retries on the send path. It runs
before the database write transaction, never under the Server lock. The transaction
rechecks authorization and deterministic recipients. Changed message sequence, active
Agent metadata, or eligible recipient set invalidates the judgment and preserves ordinary
delivery. Concurrent sends can therefore broadcast more often; no inference result may
silently apply to a different conversation snapshot.

The final decision and inbox rows commit atomically with the message. Internal
`chat_messages.delivery_routing` records model, question version, outcome, candidate and
final recipient IDs, and confidence/probability when available. It contains no credential,
conversation text, or provider error body. It is exposed by a separate authorized debug read. Existing
nonce replay and delivery retries reuse committed delivery; they never rerun the model.

## Reply expectation (removed)

From 2026-09-23 to 2026-09-25 the same request also asked an `expects_reply` Noul, stored
on inbox rows and in the audit, whose only reader suppressed chat engagement. That
suppression was removed ([ADR 0035](0035-chat-engagement-shows-as-typing.md)), so the
question, the `agent_inbox.expects_reply` column, and the audit field were deleted. The
routing request asks only the audience Choice; recipients never depended on it.

## Rollout

There is no per-Server flag or allowlist. `HAUS_TYPESAFE_API_KEY` is Server-only and
resolves through the lifecycle-specific environment contract. When configured,
semantic addressing applies to every Server. Without a credential, deterministic
delivery remains available. The Production vault currently holds an operator-requested
copy of the Development credential. Test applications inject the judgment boundary
and never call the vendor.

Synthetic evals support this initial policy, not a measured production error rate.
The v2 question was the baseline: the more restrictive v3 experiment reduced useful
narrowing. Re-evaluate any model, question or threshold change on both continuations and
new unaddressed work, including multiple humans and overlapping Agent responsibilities.

## Inspecting delivery in Dev Mode

Command-K → **Turn Dev Mode On** reveals a routing label below each durable human
message. Click it to open a popover with the committed inbox recipients, candidates, exclusions,
Jev choice, confidence and probability, threshold, elapsed time, model and prompt version.
A mention-scope judgment shows its choice as mentioned agents only, other agents too or
unclear, and a confident one reads as narrowed with the unmentioned Agents excluded. A kept
judgment says what Jev decided in plain words (for everyone, for a human, the audience
unclear, or other agents too); an uncertain one says confidence fell below the threshold.
Dev Mode is a device-local display preference; it never enables or changes routing.

Server records bypass reasons for human sends too, including DMs, replies, mentions,
disabled routing and context limits. Kept and uncertain results keep their scores; a timeout is
distinct from other provider failures. Changed context is shown as a discarded judgment,
not a successful narrowing. Older messages without an audit say **Routing not recorded**.
Recipients describe inbox delivery, not whether an Agent read or acted on a message.

The focused `chat.messageRouting` read requires current membership and access to the
message's actual Chat, including private DMs and Threads. It runs only while the App's
Dev Mode is on. It returns saved decisions and current Agent names, never reruns Jev,
and does not expose message content, credentials or raw provider errors.
