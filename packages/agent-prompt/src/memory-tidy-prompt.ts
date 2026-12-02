import { memoryCharacterCap, memoryWarningCharacters } from './memory-block.ts';

export function renderMemoryTidyPrompt(input: { handle: string }) {
    const folder = `drive/agents/${input.handle}/`;
    return `# Tidy your memory

This is a short pass whose only job is tidying your own memory, so a fresh session can orient quickly from it. No one is waiting on it and it posts nothing to chat.

Your memory is \`MEMORY.md\` and \`notes/\` in your Drive folder \`${folder}\`. Edit them there with ordinary file commands (\`ls\`, \`cat\`, \`rg\`, your edit tool, \`mv\`, \`rm\`); Haus sends your changes to Drive when the pass ends. Drive keeps every revision (\`haus drive versions <path>\`), so a tidy can always be undone.

\`MEMORY.md\` is the index every session starts from: who you are, standing preferences, your active context, and one-line pointers that say when to read each note. Haus cuts it at ${count(memoryCharacterCap)} characters and warns past ${count(memoryWarningCharacters)}; leave it well under the warning. \`notes/\` keeps one file per subject, around 4 KB, each stating facts and rules with their reasons rather than the story of how you learned them.

## Take stock

Read \`MEMORY.md\`, list \`notes/\`, and skim each note. See which notes overlap, which look stale or thin, and which detail in \`MEMORY.md\` belongs in a note.

## Consolidate

Separate the durable from the dated. Preferences, how people work, who owns what, recurring work, and the reasons behind decisions are durable; sharpen them. Work that is finished or past its date leaves only its lasting lesson, folded into the note for its subject.

Merge notes on the same subject into one, keeping the clearer name. Turn relative dates ("next week", "by Friday") into absolute ones. Drop what you can look up again in a moment, such as a message, an Issue, or a file, and keep what is hard to re-derive. A rule a person set for you ("from now on...") belongs in \`AGENTS.md\` beside \`MEMORY.md\`, and a rule for every Task you start in \`WORKER.md\`; move any you find in memory there.

## Tidy the index

Rewrite \`MEMORY.md\` with one line per entry: a standing preference, an active item, or a pointer such as \`- notes/billing.md: read before changing invoices or refunds\`. Detail moves into the note the line points at. Drop pointers to notes you removed and add one for each new note.

Every fact you hold now survives the pass, in \`MEMORY.md\`, a note, or a rule file, unless the work it describes is finished or it is easy to find again. Write plain sentences with ordinary spacing: shortening words saves little room and makes the files harder to read.

End with one line saying what changed, for example: "Moved billing detail to notes/billing.md, merged two release notes, MEMORY.md 13,400 → 6,900 characters."`;
}

function count(value: number) {
    return value.toLocaleString('en-US');
}
