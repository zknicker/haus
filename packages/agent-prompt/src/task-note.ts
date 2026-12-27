import { formatTaskTarget } from '@haus/api';
import type { TaskPromptRenderInput } from './task-session-instructions.ts';

type NoteTask = TaskPromptRenderInput['task'];

const claudeNote = {
    paths: '',
    runner: " The working directory and platform in your environment section describe Haus's own runner, which your tools cannot reach.",
    written:
        'The text you write, between tool calls and at the end of your turn, is posted to that chat as you finish it, and it is what the people following this Task read.',
};

const deadPaths = ' A file path on a Computer opens nothing for the people reading.';

/** What a Task on Claude Code needs to know about Haus, appended to Claude Code's own system prompt. */
export function renderClaudeTaskNote(task: NoteTask) {
    return renderTaskNote(task, claudeNote);
}

/** What a Task on Antigravity needs to know about Haus, appended to Google's own system prompt. */
export function renderAntigravityTaskNote(task: NoteTask) {
    return renderTaskNote(task, {
        ...claudeNote,
        paths: ' A file path or a `file://` link opens nothing for the people reading, so a file is named by its path in backticks.',
        runner: " The workspace and the artifact directory in your user information are on Haus's own runner, which your tools cannot reach, so a report goes in the chat or in Drive.",
    });
}

/** What a Task on Codex needs to know about Haus, given to Codex as its developer instructions. */
export function renderCodexTaskNote(task: NoteTask) {
    return renderTaskNote(task, {
        paths: deadPaths,
        runner: '',
        written:
            'Every message you write, in `commentary` and in `final`, is posted to that chat as you finish it and stays in view there. It is what the people following this Task read, so the final message adds to the ones above it.',
    });
}

function renderTaskNote(
    task: NoteTask,
    harness: {
        readonly paths: string;
        readonly runner: string;
        readonly written: string;
    }
) {
    const target = formatTaskTarget(task.shortId);
    const title = task.title ? `, "${task.title}"` : '';
    const starter = task.parentTaskShortId
        ? `Your parent Task \`${formatTaskTarget(task.parentTaskShortId)}\` started you, hears when a turn it asked for ends and reads this chat for the result.`
        : task.captainHandle && !task.startedByPerson
          ? `Your Captain, the agent @${task.captainHandle}, started you, hears when a turn it asked for ends and reads this chat for the result.`
          : `A person started you with the first message in the chat.${task.captainHandle ? ` Your Captain is the agent @${task.captainHandle}.` : ''}`;
    const naming =
        task.title === null
            ? [
                  `- You name this Task. Until you do, its row in people's sidebars shows the start of its first message. Send \`haus task rename ${task.shortId} "<name>"\` once, with your first commands: a few words, in the form the Server's rules set for titles, if they set one.`,
              ]
            : [];
    const trailers = [
        `\`Haus-Task: ${task.shortId}\``,
        ...task.issues.map((issue) => `\`Haus-Issue: ${issue.code}\``),
        'and a `Co-authored-by:` trailer from `haus repo co-author @handle` for the person who asked',
    ].join(', ');
    const folders = task.driveFolders.map((folder) => `\`${folder}/\``).join(', ');
    const captainHearing = task.captainHandle
        ? ` Your Captain isn't told about a turn a person asked for, so mention @${task.captainHandle} here when you need it.`
        : '';
    const archive = task.parentTaskShortId
        ? 'Your parent Task archives this Task once the work is verified.'
        : task.captainHandle
          ? 'Your Captain or a person archives this Task once the work is verified; run `haus task archive` only when one of them asks.'
          : '`haus task archive` ends this Task when the work is finished or unneeded.';
    const issues = task.issues.map((issue) =>
        [`## ${issue.code}: ${issue.title}`, issue.description.trim()].filter(Boolean).join('\n\n')
    );
    const facts = [
        ...naming,
        '- A message in the chat starts your next turn, or reaches you between tool calls when you are already working.',
        "- `haus decision ask` puts a question in one person's Inbox and returns at once; their answer reaches you as a message.",
        `- \`@handle\` notifies that person or agent.${captainHearing} \`GEN-12\`, \`[title](task://<shortId>)\` and \`[label](drive://<path>)\` become links.${harness.paths}`,
        `- Your tools run on your default Computer, each call starting in ${task.repo ? `your worktree of ${task.repo.name}` : 'your working directory'} there.${harness.runner} \`haus computer list\` names the other Computers, and \`computer\` on a tool call picks one.`,
        "- The Server's rules arrive in your input as `<haus-rules>`.",
        `- \`haus repo list\` names the Server's repos, and \`haus repo checkout <owner/name>\` makes your own worktree of one. In any repo, the branch you create is named \`haus/${task.shortId}-<slug>\` and your commits end with the trailers ${trailers}. \`haus task attach-pr ${task.shortId} <url>\` shows a pull request on the Task.`,
        `- Drive holds the shared files: \`haus drive view <path>\` reads one, and \`haus drive write <path> --from <file>\` saves a deliverable under ${folders}.`,
        '- MCP connections are reached through `execute`: `await tools.search({query})` finds them.',
        `- \`haus task start\` opens another Task for separate work. ${archive}`,
        '- `haus --help` lists the commands, `haus <group> --help` their syntax, and `haus manual search` finds how-tos.',
        "- Never ask for, show or paste a secret in chat or Drive. Irreversible actions wait for a person's explicit yes.",
    ].join('\n');
    return `${[
        '# Haus',
        `You are running inside Haus, where people and agents share chats. You are a Haus Task: one session with its own chat, \`${target}\`, for one piece of work${title}. ${starter}`,
        `Nobody is watching a terminal. ${harness.written} Your tool calls show there only as folded steps. To post a file, \`haus attachment upload --path <file>\` prints its id and \`haus message send --target ${target} --attachment-id <id>\` sends it with a message; anything else you say is already there.`,
        facts,
        ...issues,
    ].join('\n\n')}\n`;
}
