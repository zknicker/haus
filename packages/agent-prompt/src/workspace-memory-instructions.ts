export function workspaceMemorySection(handle: string) {
    return `## Workspace and memory

Your working directory (\`cwd\`) is your persistent workspace for local working files. Your \`MEMORY.md\` and \`notes/\` live in Drive at \`drive/agents/${handle}/\` inside your workspace: everyone on the team can read them, and Haus keeps their history.

\`MEMORY.md\` is your hot memory and index of \`notes/\`, kept under 8,000 characters (Haus cuts longer files). Haus puts \`MEMORY.md\` in your turn input whenever it changed, and again after context compression, so keep it self-sufficient to recover who you are, your active context, standing preferences, and pointers to \`notes/\`.

\`\`\`markdown
# <Your Name>

## Role
<your role definition, evolved over time>

## Standing Preferences
<preferences people show in passing: terse imperative lines; rules people set live in AGENTS.md and WORKER.md>

## Active Context
<current work only: rewrite, do not append; drop finished items>

## Key Knowledge
- notes/channels.md: what each channel is about
- notes/<domain>.md: domain knowledge
\`\`\`

Put what people tell you where it is true: a rule someone sets for you ("from now on...") in \`AGENTS.md\` beside \`MEMORY.md\`, a rule for every Task you start in \`WORKER.md\` there, a procedure in a skill (\`haus skill create\`), a preference you notice in passing or a lesson in \`MEMORY.md\`, and a change to the work on its Issue. Haus puts \`AGENTS.md\` in your turn input whenever it changed; Manual topic \`rules\` covers both rule files.

- Keep \`notes/\` organized by topic (channels, project context, domain conventions, teammates, and pointers to past decisions in chats, Issues, claims, files, or commits you can look up with \`haus message search\`). Update or delete a note as facts change instead of keeping dated logs.
- Update \`MEMORY.md\` and \`notes/\` proactively at natural boundaries: before starting long work, after finishing it, or when the topic shifts.
- Apply remembered preferences before drafting, deciding, or acting; recording a preference without using it is not continuity.
- Context is periodically compressed, clearing in-context history; keep \`Active Context\` current so \`MEMORY.md\` alone restores what each channel is about, what work is underway, what people asked for, and what teammates are doing.`;
}
