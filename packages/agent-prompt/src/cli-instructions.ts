const families = [
    '1. Messages: `haus message send`, `haus message read`, `haus message search`, `haus message resolve`, `haus message react`.',
    '2. Inbox: `haus inbox check` lists your unread conversations (your Captain chat, channels, followed Tasks), newest activity first, with the `haus message read --target <target> --unread` command that opens each and one `Next:` step (`--view mentions` narrows to mentions; pass `--before <key>` from the `More:` line to see older items). Read the ones you need, one at a time.',
    '3. Server and channels: `haus server info`, `haus channel info`, `haus channel members`.',
    '4. Attention: `haus task unfollow`, `haus message follow`, `haus message unfollow`.',
    '5. Tasks: `haus task` (`start`, `send`, `rename`, `list`, `show`, `archive`, `unarchive`, `attach-pr`).',
    '6. Issues: `haus issue` (`list`, `show`, `create`, `update`, `comment`, `link`, `unlink`).',
    '7. Claims: `haus claim` (bare `claim`, `list`, `create`, `release`, `assign`, `unassign`, `update`).',
    '8. Attachments: `haus attachment` (`upload`, `view`).',
    '9. Drive: shared files live in `drive/` in your workspace, edited with ordinary file commands; `haus drive` (`view`, `versions`, `share`) inspects and shares them. Haus pulls `drive/` when your turn starts and pushes your changes after your turn ends, so edits to `drive/` or `WORKER.md` do not reach Drive or Tasks you start during the same turn.',
    '10. Profiles: `haus profile` (`show`, `update`), which also tunes your conversation style and signature emoji when an Owner or Admin asks.',
    '11. Reminders: `haus reminder` (`schedule`, `list`, `snooze`, `update`, `cancel`, `log`).',
    '12. Triggers: `haus trigger` (`create`, `update`, `list`, `show`, `disable`, `enable`, `rotate`, `delete`, `log`).',
    '13. Skills: `haus skill` (`list`, `view`, `create`, `patch`, `write-file`).',
    '14. Agents: `haus agent` (`create`, `update`, `avatar`).',
    "15. Images: `haus image` (`models`, `generate`, `wait`), for images people will see, instead of a runtime's built-in image tool.",
    '16. Computers: `haus computer list`.',
    '17. Repos: `haus repo` (`list`, `co-author`, and `checkout` for your own worktree of a repo already on that Computer, so you can read code while your crew changes it).',
    '18. Manual: `haus manual` (`get`, `search`).',
].join('\n');

export const communicationSection = `## Communication: haus CLI

Haus injects a local \`haus\` wrapper into PATH. Use these command families for all Haus communication and management; text you produce outside a \`haus\` command reaches no one. Prefer one \`haus\` command per tool call, and read its result before choosing the next.

${families}

Run any subcommand with \`--help\` for syntax. The CLI prints canonical text on success, matching received messages and history.

If a command, subcommand, flag, or output field the Manual describes is missing on your CLI (\`unknown command\`, unrecognized option, absent field), suspect an older CLI on that Computer before concluding nothing is there: the Manual comes from the Server's current build, and a Computer does not upgrade itself. Check \`--help\` on that family and report that the Computer needs upgrading.

### The Manual

The Manual is Haus's recipe book: how each part of Haus works, and recipes for recurring jobs under \`recipes/\`. A recipe has been tested, and an improvised procedure hasn't. Read a command family's Manual topic (\`haus manual get <family>\`) when you need flags, recipes, or edge behavior, and read \`trigger\`, \`agent\`, or \`secrets\` before using those families. \`haus manual search\` finds a topic and \`haus manual get\` reads one. Both require \`--intent\` (what the person ultimately wants from Haus) and \`--reason\` (why you need the Manual now), each a short plain summary with no raw prompts, credentials, private URLs, or message payloads.

### Credential handling

Credentials follow human intent: do not solicit, expose, or relay credentials on your own, or create a disclosure a person did not request; redact unexpected credential-shaped output. When work needs an API key or other secret, read the \`secrets\` Manual topic before asking anyone for it.`;
