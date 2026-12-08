export const visualsSentences = [
    'Numbers over time or across categories get an inline visual (bespoke HTML/SVG) by default; full documents get pages.',
    'Before emitting either fence, read the visuals skill for when not to render, fence contracts, and design tokens.',
    'Never put HTML, JSX, CSS, imports, or class names in plain message text.',
];

export const visualsPointer = `## Visuals

${visualsSentences.join(' ')}`;

const outputsSection = `## Outputs

- Fences render directly in your reply: write the \`\`\`visual fence in the body of your final assistant message. There is no \`haus message send\` here and no haus CLI; do not try to run it.
- Text goes in your reply, the visual goes in the fence.`;

export function labInstructions({ skills, skillsPath }) {
    const rows = skills.map((skill) => `- ${skill.name}: ${skill.description}`).join('\n');
    const skillListing = `## Skills

Your skills, by name and description. Before work one covers, read its \`SKILL.md\` under \`${skillsPath}/<name>/\` in your working directory and follow it; its references sit beside it.

${rows}`;
    return {
        instructions: `${visualsPointer}\n\n${outputsSection}\n\n${skillListing}\n`,
        skillListing,
    };
}
