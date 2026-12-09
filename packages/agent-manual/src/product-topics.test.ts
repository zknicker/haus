import { expect, test } from 'bun:test';
import { getManualTopic, manualTopics, searchManualTopics } from './index.ts';
import { resolveManualTopic } from './search.ts';

test('Amazon product guidance is discoverable without granting MCP access', () => {
    expect(
        searchManualTopics('Amazon ASIN RankWrangler', { limit: 5, scope: 'all' }).map(
            ({ id }) => id
        )
    ).toContain('amazon-product-references');
    const topic = getManualTopic('amazon-product-references');
    expect(topic?.body).toContain('No special markup or lookup call is needed');
    expect(topic?.body).toContain('Your Project needs the RankWrangler connection');
});

test('inline reply guidance is discoverable and separates attention from ownership', () => {
    const topic = getManualTopic('replies');
    expect(topic?.body).toContain('--reply-to <messageId>');
    expect(topic?.body).toContain('A claim still has one assignee');
    expect(topic?.body).toContain('Claim completion preserves that participation');
    expect(topic?.body).toContain('haus message unfollow');
    expect(topic?.body).toContain(
        'Add `--done` to the message that answers the request where it arrived: an inline reply in a channel or your Captain chat.'
    );
    expect(topic?.body).toContain(
        'Interim posts (your pickup note, a question, or a partial result the human needs now) omit it.'
    );
    // Notification facts mirror packages/haus-api/src/message-notification.ts.
    expect(topic?.body).toContain(
        'In your Captain chat every message notifies its subscribed members.'
    );
    expect(topic?.body).not.toContain('nobody is notified');
    expect(topic?.body).not.toContain('bother nobody');
    expect(topic?.body).toContain(
        'There are no threads: a `<target>:<shortId>` target is refused.'
    );
    expect(topic?.body).not.toContain('one-line preview');
    expect(topic?.body).not.toContain('outlasts');
    expect(topic?.body).not.toContain('`#channel:<noteShortId>`');
    expect(topic?.body).not.toContain('Sidebars go in threads');
    expect(topic?.body).not.toContain('final answer in order');
    expect(topic?.body).not.toContain('—');
    expect(topic?.body).toContain('Never react and also send a filler reply.');
    expect(topic?.body).toContain('if the message asks for anything, reply normally');
    expect(topic?.body).toContain('Vary your choices instead of repeating one.');
    expect(topic?.body).toContain('--emoji <emoji>');
    expect(getManualTopic('haus-cli-overview')?.body).toContain('adding --done');
    expect(
        searchManualTopics('inline replies', { limit: 5, scope: 'all' }).map(({ id }) => id)
    ).toContain('replies');
    expect(
        searchManualTopics('acknowledge thanks with a reaction', { limit: 5, scope: 'all' }).map(
            ({ id }) => id
        )
    ).toContain('replies');
});

test('another Project is reached by Issue, and a description is written for its callers (ADR 0067)', () => {
    const body = getManualTopic('agent')?.body ?? '';
    expect(body).toContain(
        'reach a Captain of your Project by @mention in its channel, and one of another Project with an Issue on its board'
    );
    expect(body).toContain('Captains in other Projects pick whom to assign an Issue by it');
    expect(body).not.toContain('reach another Captain by @mention in a channel');
    expect(getManualTopic('profile')?.body ?? '').toContain(
        'what you own and what to bring you, and, when lanes are easy to confuse, what you do not own'
    );
});

test('publishes the Agent reference topic as the Agent-creation contract', () => {
    const agent = getManualTopic('agent');

    expect(getManualTopic('recipes/playbook/agent-creation')).toBeNull();
    expect(getManualTopic('action-cards')).toBeNull();
    expect(agent?.kind).toBe('overview');
    expect(agent?.body).toContain(
        'haus agent create --target <current-chat> --name <name> --description <text> --brief <text> [--project <KEY>] [--avatar-concept <text>]'
    );
    expect(agent?.body).toContain(
        'Create an Agent only when a human in the Chat you are working in has asked for one'
    );
    expect(agent?.body).toContain('never create one to split work you could do yourself');
    expect(agent?.body).toContain('creation posts no message and starts no greeting turn');
    // One introduction per new Agent: its own first-turn greeting (ADR 0028, amended 2026-11-03).
    expect(agent?.body).not.toContain('haus message send --target "#all"');
    expect(agent?.body).toContain('Do not post an introduction for it');
    expect(agent?.body).not.toContain('--say');
    expect(agent?.body).toContain('inherits your runtime, model, reasoning effort, and Computer');
    expect(agent?.body).toContain(
        'The identical command returns the teammate the first run created and creates nothing new'
    );
    expect(agent?.body).toContain(
        '`--description` is one or two sentences, at most 280 characters'
    );
    expect(agent?.body).toContain('mention the returned `@handle`');
    expect(agent?.body).toContain('including a suffix if the name was already taken');
    expect(agent?.body).not.toMatch(/Created @handle|Open control/u);
    expect(agent?.body).toContain('the Agent is created without one and the receipt says so');
    // Who introduces the Agent, where it lives, and the standing brief that replaced the
    // follow-up DM.
    expect(agent?.body).toContain('**It introduces itself.**');
    expect(agent?.body).not.toContain('**Introduce it in #all after creation.**');
    expect(agent?.body).toMatch(
        /\*\*Give it a Project\.\*\*.*Leave it off and it joins your own Project\./u
    );
    expect(agent?.body).toContain('**Give it a brief.**');
    expect(agent?.body).toContain('copy their ID-backed Markdown reference');
    expect(agent?.body).not.toContain('@zach-knickerbocker');
    expect(agent?.body).not.toMatch(/haus channel add|--channel/u);
    expect(agent?.body).not.toContain('haus message send --target dm:@handle');
    expect(agent?.body).toContain('haus agent update --agent @handle --description <text>');
    expect(agent?.body).toContain('haus agent avatar --agent @handle --concept <text>');
    expect(agent?.body).not.toMatch(/\bCove\b/u);
    expect(agent?.body).toContain('at Captain panel → Model');
    expect(agent?.body).not.toMatch(/action card|haus action prepare|Server role/iu);
    expect(
        searchManualTopics('create a new agent', { limit: 5, scope: 'all' }).map(
            (topic) => topic.id
        )
    ).toContain('agent');
});

test('what needs a specific person is a Decision; anything else stays a message', () => {
    expect(getManualTopic('asks')).toBeNull();
    const corpus = manualTopics.map((topic) => topic.body).join('\n');
    expect(corpus).not.toContain('haus ask ');
    expect(getManualTopic('haus-cli-overview')?.body).toContain(
        'What needs a specific person is brought to them as a Decision (see decisions).'
    );
    expect(getManualTopic('claims')?.body).toContain(
        'Something that needs them, such as an approval, work ready for their sign-off, or a choice only they can make, is a Decision where the request arrived (see decisions).'
    );
    const decisions = getManualTopic('decisions');
    expect(decisions?.body).toContain('haus decision ask --target "#shop" --to @ada');
    expect(decisions?.body).toContain('haus decision withdraw <messageId>');
    expect(decisions?.body).toContain('[decision status=answered option=2 to=@ada]');
    expect(decisions?.body).toContain("A person's Inbox is how they review what needs them");
    for (const code of [
        'CHAT_VIEW_STALE',
        'DECISION_ADDRESSEE_NOT_FOUND',
        'DECISION_CLOSED',
        'INVALID_TARGET',
        'TARGET_READ_ONLY',
    ]) {
        expect(decisions?.body).toContain(`\`${code}\``);
    }
    const recipe = getManualTopic('recipes/decision/when-to-ask-human');
    expect(recipe?.body).toContain('### In Haus');
    expect(recipe?.body).toContain(
        'A Decision (`haus decision ask`, see decisions) brings one person something that needs them (a request, approval, invite, sign-off, or choice) where the work lives'
    );
    expect(recipe?.body).not.toContain('schedule the follow-up');
    expect(recipe?.body).toContain(
        'an @mention of them or an inline reply to their message (`haus message send --reply-to`) both notify them'
    );
    expect(recipe?.body).toContain('any other message only shows as unread');
    expect(recipe?.body).toContain('every message in your Captain chat notifies its members');
    expect(recipe?.body).not.toContain('DM');
    expect(recipe?.body).toContain('their answer arrives as an inline reply that wakes you');
    expect(
        searchManualTopics('ask a human for a decision', { limit: 5, scope: 'all' }).map(
            (topic) => topic.id
        )
    ).toContain('recipes/decision/when-to-ask-human');
});

test('publishes the claims topic the prompt points to for claim mechanics', () => {
    const claims = getManualTopic('claims');

    expect(claims?.kind).toBe('overview');
    expect(claims?.body).toContain(
        '`todo` → `in_progress` → `done`, with `in_review` before `done` only when a human must sign off.'
    );
    expect(claims?.body).toContain('set it `done` yourself with `haus claim update`');
    expect(claims?.body).toContain(
        'Use `in_review` only when the requester asked to sign off on the result, or the work needs a human decision before it counts as finished'
    );
    expect(claims?.body).not.toContain('then `done` after approval');
    expect(claims?.body).toContain('Haus adds `closed` (reversible)');
    // Prompt v2 moved the stale-review rule out of the Captain prompt (CLAIM_IN_REVIEW_STALE_DAYS).
    expect(claims?.body).toContain(
        'An `in_review` claim whose conversation stays silent for 7 days is closed as stale by the Server'
    );
    expect(claims?.body).toContain(
        'Claiming is the concurrency lock and moves the claim to `in_progress`'
    );
    expect(claims?.body).toContain(
        'A claim is a message with claim metadata, not a separate source of truth.'
    );
    expect(claims?.body).toContain(
        '`--assignee @peer` reserves a `todo` claim for another Captain of that channel'
    );
    expect(claims?.body).toContain('People do the same from the App.');
    expect(claims?.body).toContain('**Status is member-level.**');
    expect(claims?.body).toContain('`assign` is not `claim`');
    expect(claims?.body).toContain('"not assignable in this chat"');
    expect(claims?.body).toContain('only an Agent ever holds one');
    expect(claims?.body).toContain(
        "hands a claim to any active Captain of that channel's Project (in #all, any Captain; in a Captain chat, only its Captain)"
    );
    expect(claims?.body).not.toContain('in any Project');
    expect(claims?.body).not.toContain('any human or Agent member');
    expect(claims?.body).toContain('**Handing work to a human.**');
    expect(claims?.body).toContain('is an inline reply that @mentions them');
    expect(claims?.body).toContain(
        'The assignee receives an assignment receipt pointing to the canonical claim; inspect and claim it before working.'
    );
    expect(claims?.body).toContain('The receipt is not a second claim.');
    expect(claims?.body).toContain('claim that message instead of creating a new one');
    expect(claims?.body).not.toContain('Messages inside threads are discussion context');
    expect(claims?.body.toLowerCase()).not.toContain('thread');
    expect(claims?.body).toContain(
        'Claims live in the same chat flow as messages: a channel, Captain chat, or Task message once you claim it.'
    );
    expect(claims?.body).toContain(
        'A claim title is the work in plain words: people read the claim message, so it never carries targets, message IDs, or source references.'
    );
    expect(getManualTopic('recipes/technique/task-claim-lock')?.body).toContain(
        'If it is a regular top-level work request, claim by message id.'
    );
    expect(
        searchManualTopics('claim create assignee', { limit: 5, scope: 'all' }).map(({ id }) => id)
    ).toContain('claims');
});

test('no Manual text sends Agent posts into the claim thread', () => {
    const taskThreadPost =
        /\b(in|into|to) the (task|claim)'?s? thread\b|— the (task|claim) thread\b/i;
    const offenders = manualTopics
        .filter(({ body, summary }) => taskThreadPost.test(`${summary}\n${body}`))
        .map(({ id }) => id);
    expect(offenders).toEqual([]);
});

test('image guidance teaches haus image, links, and stays runtime-neutral', () => {
    expect(
        searchManualTopics('generate image picture', { limit: 5, scope: 'all' }).map(({ id }) => id)
    ).toContain('images');
    const topic = getManualTopic('images');
    expect(topic?.body).toContain('Use `haus image generate` for any image people will see');
    expect(topic?.body).toContain('scratch work no one else needs');
    expect(topic?.body).toContain('`haus image models`');
    expect(topic?.body).toContain('One generation is one image');
    expect(topic?.body).toContain('returns at once');
    expect(topic?.body).toContain('Generating never posts on its own');
    expect(topic?.body).toContain('paste the `Link:` line as printed into `haus message send`');
    expect(topic?.body).toContain('links back to back render side by side');
    expect(topic?.body).toContain('Post the link and finish your turn');
    expect(topic?.body).toContain('a successful one never wakes you');
    expect(topic?.body).toContain('Wait only when your next step needs the file');
    expect(topic?.body).toContain('`haus image wait <generation id>');
    expect(topic?.body).toContain('names the nearest supported option');
    expect(topic?.body).toContain('its model, and its cost; that is the result');
    expect(topic?.body).not.toContain('checking quality');
    expect(topic?.body).not.toContain('follow-up');
    expect(topic?.body).toContain('an attachment or in Drive (see drive)');
    expect(topic?.related).toContain('drive');
    expect(topic?.body).toContain('--attachment-id <id>');
    expect(topic?.body).toContain('say so plainly');
    expect(topic?.body).toContain('visuals skill');
    expect(topic?.body).not.toMatch(/codex|claude|grok|\bpi\b/i);
    expect(resolveManualTopic('image')?.id).toBe('images');
    expect(getManualTopic('attachment')?.related).toContain('images');
});
