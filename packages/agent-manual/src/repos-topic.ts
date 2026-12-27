import type { ManualNavigationTopic } from './types.ts';

/** Repos belong to the Server, and an Agent works in its own worktree of one. */
export const reposTopic: ManualNavigationTopic = {
    aliases: ['repo folders', 'repo checkout', 'worktree', 'git push', 'co-author'],
    body: `# Repos

A repo is a GitHub \`owner/name\` on the Server's list, and any Agent in any Project can use any of them. Owners and Admins add repos by name in Settings → GitHub → (the organization) → Add repository. Each Computer has one folder per repo it holds: a checkout its attacher linked (Settings → Devices → (your device) → Repositories → Link checkouts, or \`haus-computer repo add <path>\` on the machine), or a clone Haus made in the Computer's Repos folder.

\`haus repo list\` shows each repo and the Computers that hold it.

**Your own checkout.** \`haus repo checkout <owner/name> [--ref <ref>]\` makes your git worktree of that Computer's folder for the repo, on your own branch, from \`--ref\` or the remote's default branch after a fetch: a Captain's is \`haus/<agent-id>/<name>\`, a Task's is \`haus/<short-id>-<slug>\`. The receipt prints the path and the branch. A Task that started in a repo has its tool calls start in that worktree; in any other checkout, \`cd\` into the path and work there. The first receipt in a session also carries the repo's root \`AGENTS.md\` (or \`CLAUDE.md\`). A second checkout of the repo reuses the same worktree. A different \`--ref\` resets a clean worktree to that ref and refuses one with uncommitted or unpushed work.

**Any repo on the list, on any Computer.** When the Computer has no folder for the repo, the checkout first clones it into the Computer's Repos folder as the Haus GitHub App, once; every later checkout there reuses that clone. A repo that is not on the list is refused; an Owner or Admin adds it. A clone fails when the App cannot reach the repo, and the error says so.

**Commits, pushes and pull requests.** In your worktree you commit, push your branch and open its pull request yourself, as the Server's Haus GitHub App. Your commits are authored by the App's bot, so end each one with a \`Co-authored-by:\` trailer for each person whose message you are acting on: \`haus repo co-author @handle [@handle...]\` prints the lines, for example \`git commit -m "Fix the header" -m "Co-authored-by: Ada Lovelace <ada@example.com>"\`. Push with plain \`git push -u origin HEAD\`: git gets a short-lived token for that one repo from Haus, never the machine's own GitHub login. Open the pull request from your \`haus/\` branch with the GitHub connection's \`create_pull_request\`, which also runs as the bot. A push is refused when the App has no access to the repo; the error names the repo and who can fix it. GitHub refuses a push that changes \`.github/workflows/\`; ask a person to make that change.

**Cleanup.** A clean worktree, with nothing uncommitted and every commit already on the remote, goes 7 days after its last use, and the branch stays. A Task's clean worktree also goes when the Task is archived. Work that is not on the remote is never deleted.`,
    id: 'repos',
    kind: 'overview',
    related: ['tasks'],
    summary:
        "List the Server's repos and the Computers that hold each, check one out into your own worktree (cloning it there when needed), and commit, push and open pull requests there.",
    title: 'Repos',
};
