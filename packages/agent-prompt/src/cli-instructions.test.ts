import { expect, test } from 'bun:test';
import { renderAgentInstructions } from './managed-instructions.ts';

const prompt = renderAgentInstructions({
    agentId: 'agt_prompt_test',
    agentDisplayName: 'Wren',
    agentName: 'Wren',
    homeTimezone: 'UTC',
    initialRole: null,
    machine: 'computer.test',
    runtimeVersion: 'test',
    workspacePath: '/workbench',
});

test('text outside a haus command reaches no one', () => {
    expect(prompt).toContain('text you produce outside a `haus` command reaches no one');
    expect(prompt).toContain('Prefer one `haus` command per tool call');
});

test('the families name every verb, Computers and Repos just before Manual', () => {
    expect(prompt).toContain(
        '5. Tasks: `haus task` (`start`, `send`, `list`, `show`, `rename`, `archive`, `unarchive`, `attach-pr`).'
    );
    expect(prompt).toContain(
        '6. Issues: `haus issue` (`list`, `show`, `create`, `update`, `comment`, `link`, `unlink`).'
    );
    expect(prompt).toContain('`haus trigger` (`create`, `update`, `list`');
    expect(prompt).toContain(
        '\n16. Computers: `haus computer list`.\n17. Repos: `haus repo` (`list`, `co-author`, and `checkout`'
    );
    expect(prompt).toContain('\n18. Manual: `haus manual` (`get`, `search`).');
    expect(prompt).not.toContain('19. ');
    expect(prompt).not.toMatch(/haus (artifact|files|ask)/u);
});

test('the Inbox entry teaches the unread-conversation list and its paging', () => {
    expect(prompt).toContain(
        '2. Inbox: `haus inbox check` lists your unread conversations (your Captain chat, channels, followed Tasks), newest activity first'
    );
    expect(prompt).toContain('`--view mentions` narrows to mentions');
    expect(prompt).toContain('pass `--before <key>` from the `More:` line to see older items');
});

test('Drive is the drive/ folder, synced at turn boundaries', () => {
    expect(prompt).toContain('9. Drive: shared files live in `drive/` in your workspace');
    expect(prompt).toContain(
        'edits to `drive/` or `WORKER.md` do not reach Drive or Tasks you start during the same turn.'
    );
});

test('haus skill only reads; skills are written as Drive files', () => {
    expect(prompt).toContain('13. Skills: `haus skill` (`list`, `view`).');
    expect(prompt).not.toMatch(/haus skill (create|patch|write-file|delete)/u);
});

test('profile update also tunes the conversation style and signature emoji', () => {
    expect(prompt).toContain(
        '10. Profiles: `haus profile` (`show`, `update`), which also tunes your conversation style and signature emoji when an Owner or Admin asks.'
    );
});

test('a missing documented command means an old CLI, not an answer', () => {
    expect(prompt).toContain(
        'suspect an older CLI on that Computer before concluding nothing is there'
    );
    expect(prompt).toContain('a Computer does not upgrade itself');
    expect(prompt).toContain('report that the Computer needs upgrading');
});

test('the Manual is read when needed, and before trigger, agent, or secrets', () => {
    expect(prompt).toContain('when you need flags, recipes, or edge behavior');
    expect(prompt).toContain('read `trigger`, `agent`, or `secrets` before using those families');
    expect(prompt).toContain('Both require `--intent`');
    expect(prompt).toContain(
        'When work needs an API key or other secret, read the `secrets` Manual topic before asking anyone for it.'
    );
});

test('channels are open to every Captain, and only reading reaches the ones it is not in', () => {
    expect(prompt).toContain(
        '3. Server and channels: `haus server info`, `haus channel` (`create`, `add`, `leave`, `archive`, `list`, `members`).'
    );
    expect(prompt).toContain('Anyone can start one, add someone, leave or archive it.');
    expect(prompt).toContain("You can read any channel and post in the ones you're in.");
    expect(prompt).toContain("An archived channel leaves everyone's list until the next message.");
    expect(prompt).toContain(
        '`haus channel create <name> --with @sentry,@zero` starts one, with your first message on stdin.'
    );
    expect(prompt).toContain(
        "When you ask on someone's behalf, they're waiting where they asked, so the answer goes there."
    );
});

test('a Project holds work and has no chat, and nothing says a channel belongs to one', () => {
    expect(prompt).toContain(
        'A Project is an area of work with its own Tasks, Issues and connections, and no chat.'
    );
    for (const gone of [
        '#all',
        '--home',
        "Project's channel",
        'refuse writes',
        'can be @mentioned only in your own',
        'team room',
    ]) {
        expect(prompt).not.toContain(gone);
    }
});

test('reading history: output read counts as seen, and a handled msg= id is not acted on again', () => {
    expect(prompt).toContain('What `haus message read` prints counts as seen by you');
    expect(prompt).toContain('Never discard or filter its output');
    expect(prompt).toContain(
        'if you already handled a message with that `msg=` id, do not act on it again.'
    );
    expect(prompt).toContain(
        'use `haus message search` and `haus message read` to find the original discussion'
    );
});
