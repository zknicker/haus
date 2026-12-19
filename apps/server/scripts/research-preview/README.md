# Private Google research trial

This operator script runs independently of Haus Server. Nothing starts on sign-in. Each run
covers one Captain with one Gmail and one primary Calendar connection granted to their
Project by the same operator. The script has no delivery path or production writes.

Run on a trusted operator host with the Server database and Google client environment,
Bun, and an authenticated Codex CLI. Get permission to send evidence to that account first.
Use a new private directory outside the checkout.

```sh
bun apps/server/scripts/research-preview/run.ts --server "$serverId" --captain "$agentId" \
  --directory "$HOME/.haus-research-preview/$trial" --watch
```

Startup checks access and anchors a 24-hour trial. Omit `--watch` for just that check.
Restarting with the same directory keeps the original clock. Every two hours a single
window admits up to 20 unseen changes. Skip missed windows. A failed batch stays eligible
at the next window. Each window admits at most one review plus one pass with a requested
attachment. A failed final window or excess events at the end need operator review.

Google reads cover inbox messages since startup except Promotions and the primary
calendar for 15 days from startup. Mail archived before polling can be missed. Calendar
events use ID and ETag. Up to 50 nearby events inform an active review. Only new mail or
a changed event starts research. Records can include sender, subject, 3,500 characters
of text or a snippet, event details and requested attachment text. The model receives
the Captain description and previous checkpoint, without chat, Task or reminder history.

Review private results on that host. Treat notes and citations as unverified proposals.
The SQLite journal contains sensitive text and identifiers. No message bodies are cached
as separate records. Keep the journal out of Git and shared logs.

```sh
sqlite3 -readonly "$HOME/.haus-research-preview/$trial/preview.sqlite" \
  'select at, changes, opened, previews from runs order by rowid'
```

Run `bun test apps/server/scripts/research-preview/preview.test.ts` for offline checks.

## Seven-day insight pilot

The separate `pilot.ts` entry point can deliver to one explicitly selected general-purpose Captain
on a single-owner Server. It requires the matching Server and runner release. The Google operator
must be the only active human and the Server owner. Review the Captain’s assigned Haus Claude connection
before starting. In addition to the preview inputs, it receives up to 12 short excerpts from the
Captain chat and up to 20 each of active Task titles, scheduled reminders and recent Decisions
from that chat. The operator must approve sending this evidence and enabling delivery.

Bundle with `bun build apps/server/scripts/research-preview/pilot.ts --target bun --outfile pilot.js`
on the trusted host or transfer the bundle to it. Use the Server database and Google environment
and the Server secrets configuration for the Captain’s Opus 5.5 connection. Run `bun pilot.js check SERVER CAPTAIN /absolute/private/directory`
to verify access and run a synthetic quiet check. Use a new directory for each pilot. Replace `check` with `start` once to provision
the private Trigger. Run `tick` every few minutes under the same operator. The first tick in each
two-hour window claims it once, including after restarts. Run `stop` to disable early. The first
tick after seven days disables the Trigger. Stop the host job too. Server rejects expired batches
independently. Disabling the Trigger in Automations also stops new scans.

The private journal stores findings and pending batches together. A failed delivery retries with
the same key on the next successful scan. Logs contain the window, stage, call count on success,
error class or numeric status on failure and outstanding change count on success. Review the last
window for pending batches and excess changes. The journal and webhook credential stay private.
Compare the journal's batch fire IDs to inbox receipts and explicitly attributed messages. Review
usefulness, duplicates, cost and missed changes before any expansion.
