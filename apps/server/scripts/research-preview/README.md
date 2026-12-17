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
  'select at, changes, opened, proposals from runs order by rowid'
```

Run `bun test apps/server/scripts/research-preview/preview.test.ts` for offline checks.
