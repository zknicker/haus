import { expect, test } from 'bun:test';
import { getManualTopic, resolveManualTopic, searchManualTopics } from './index.ts';

const body = getManualTopic('repos')?.body ?? '';

test('repos belong to the Server and haus repo list shows the Computers that hold each', () => {
    expect(body).toContain(
        "A repo is a GitHub `owner/name` on the Server's list, and any Agent in any Project can use any of them."
    );
    expect(body).toContain(
        'Owners and Admins add repos by name in Settings → GitHub → (the organization) → Add repository.'
    );
    expect(body).toContain('Settings → Devices → (your device) → Repositories → Link checkouts');
    expect(body).toContain('`haus repo list` shows each repo and the Computers that hold it.');
    expect(body).toContain('`haus-computer repo add <path>`');
});

test('haus repo checkout makes your own worktree on a named branch, cloning the repo when needed', () => {
    expect(body).toContain('`haus repo checkout <owner/name> [--ref <ref>]`');
    expect(body).toContain(
        "a Captain's is `haus/<agent-id>/<name>`, a Task's is `haus/<short-id>-<slug>`"
    );
    expect(body).toContain(
        "The first receipt in a session also carries the repo's root `AGENTS.md`"
    );
    expect(body).toContain('`cd` into the path and work there');
    expect(body).toContain(
        'A different `--ref` resets a clean worktree to that ref and refuses one with uncommitted or unpushed work.'
    );
    expect(body).toContain(
        "the checkout first clones it into the Computer's Repos folder as the Haus GitHub App, once"
    );
    expect(body).not.toContain('it never clones');
    expect(body).toContain(
        'A clone fails when the App cannot reach the repo, and the error says so.'
    );
    expect(body).toContain('goes 7 days after its last use, and the branch stays');
    expect(body).toContain("A Task's clean worktree also goes when the Task is archived.");
});

test('Agents push and open pull requests as the bot, with a co-author trailer per asker', () => {
    expect(body).toContain("as the Server's Haus GitHub App");
    expect(body).toContain('`haus repo co-author @handle [@handle...]` prints the lines');
    expect(body).toContain(
        '`Co-authored-by:` trailer for each person whose message you are acting on'
    );
    expect(body).toContain('Push with plain `git push -u origin HEAD`');
    expect(body).toContain("never the machine's own GitHub login");
    expect(body).toContain("with the GitHub connection's `create_pull_request`");
    expect(body).toContain('the error names the repo and who can fix it');
});

test('the repo family noun and its words resolve to the repos topic', () => {
    expect(resolveManualTopic('repo')?.id).toBe('repos');
    expect(resolveManualTopic('worktree')?.id).toBe('repos');
    expect(
        searchManualTopics('repo checkout worktree', { limit: 3, scope: 'all' }).map(({ id }) => id)
    ).toContain('repos');
});
