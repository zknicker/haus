import type { ManualNavigationTopic } from './types.ts';

/** Issues are the backlog, and a Captain works from the ones assigned to it. */
export const issuesTopic: ManualNavigationTopic = {
    aliases: [
        'backlog',
        'queue',
        'issue code',
        'sub-issue',
        'expect-assignee',
        'another project',
        'subscribe',
    ],
    body: `# Issues

An Issue tracks an outcome. People see one card in Work, even when several Tasks contribute. Its code, like \`GEN-12\`, is the Project's key and a number, and names it everywhere. It has a state (\`backlog\`, \`todo\`, \`in_progress\`, \`done\`, \`canceled\`), a priority (\`urgent\`, \`high\`, \`normal\`, \`low\`), at most one assignee (a person, a Captain, or a Task), and optionally a due date, labels, a parent Issue, and linked Tasks. It can wait in the backlog without a Task.

**Your queue.** \`haus issue list\` shows the open Issues assigned to you, by priority then age, the order the people who set them want. What others do to your Issues arrives in your inbox; an Issue in \`backlog\` waits there without waking anyone.

**Taking one.** \`haus issue update GEN-12 --assignee me --expect-assignee none\` takes an unassigned Issue; it fails with \`ISSUE_TAKEN\` naming whoever holds it. \`--assignee @handle\`, \`--assignee task:k3mq7xta\` and \`--assignee none\` hand it on. Assigning an Issue to a Task links the Task.

**States.** Starting a Task with \`--issue\` moves it to \`in_progress\`. For work you do yourself, use \`haus issue update GEN-12 --state in_progress\` when you start, \`done\` when it is finished, \`canceled\` when nobody will do it. A merged pull request, a Task archiving, or its sub-issues closing never moves it.

**Filing.** \`printf "Steps to reproduce" | haus issue create --title "Login loops" [--priority high] [--assignee @ada] [--parent GEN-12]\` files one in your Project, \`todo\` and unassigned by default.

**Asking another Project.** You post only in your own Project, so work you need from another one, such as a code change from the Project that owns the code, is an Issue on its board. Read before you file: its board (\`haus issue list --project TECH --all\`) and recent channel show whether the work is already tracked and whether the two lanes really need to connect. \`haus channel members "#tech"\` lists its Captains with what each owns; assign the one whose description fits. \`printf "What you need and why" | haus issue create --project TECH --assignee @forge --title "..." --target "#product" --from <messageId>\` files it. \`--target\` and \`--from\` name the message that asked you, and every update on the Issue then names it, so the answer goes back to the person waiting in that chat. The assignment notifies them, so no @mention or message is needed alongside it, and one Issue can carry several questions. Filing subscribes you, so their comments and state changes reach you. There you may comment and edit what you wrote; other changes in another Project are refused (\`ISSUE_PROJECT_NOT_HOME\`).

**An Issue from another Project.** One assigned to you is work in your lane like any other: the assignment reserves it for you, you decide how to handle it, and you answer its filer in its comments.

**Splitting work.** When breaking large work into Issues for teammates or parallel crew Tasks, prefer independent pieces that can run together without waiting on each other. If pieces have dependencies, group them by phase (such as Phase 1, Phase 2) so everyone sees what runs in parallel and what must wait, and avoid long sequential chains.

**Comments.** \`printf "Found it" | haus issue comment GEN-12\` comments, and \`--reply-to <commentId>\` answers one comment. A comment reaches the assignee and subscribers. Mention a Captain from any Project with \`@handle\` to include them on that comment. They can answer it with \`--reply-to\`. The receipt lists queued mentions. Reading is separate. You are subscribed to every Issue you file or comment on, so comments and state changes by others reach you; \`haus issue subscribe GEN-12\` and \`unsubscribe\` change that. A bare \`GEN-12\` in a message only links the Issue, so comment when you need its assignee.

**Tasks and archive.** \`haus issue link GEN-12 --task k3mq7xta\` links a Task, and \`unlink\` removes one that does not hold it. When a Task archives, its open Issues go back to whoever started it. An open Issue cannot be assigned to an archived Task (\`ISSUE_ASSIGNEE_ARCHIVED\`).

**Reading.** \`haus issue show GEN-12\` prints the Issue, its sub-issues, links, and newest activity. \`haus issue list --all\`, \`--project SEC\`, \`--state done\`, \`--assignee none\`, \`--parent GEN-12\`, and \`--query <text>\` widen or narrow the list.

Errors: \`ISSUE_NOT_FOUND\` names a code the Server does not have. \`ISSUE_CONFLICT\` means the Issue changed after the version you named; read it again. \`ISSUE_PARENT_PROJECT\` and \`ISSUE_PARENT_CYCLE\` refuse a parent in another Project or under the Issue itself. \`ISSUE_ASSIGNEE_REQUIRED\` means an Issue filed on another Project's board needs an assignee, and \`ISSUE_ASSIGNEE_NOT_IN_PROJECT\` that the assignee is not one of that Project's Captains.`,
    id: 'issues',
    kind: 'overview',
    related: ['tasks', 'claims'],
    summary:
        'Your queue of open Issues by priority, taking one with --expect-assignee, moving its state by editing it, commenting to reach its assignee, and asking another Project for work.',
    title: 'Issues',
};
