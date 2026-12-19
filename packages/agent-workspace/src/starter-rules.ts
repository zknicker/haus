export function starterAgentRules(agentName: string) {
    return `# ${agentName} rules\n`;
}

export function starterCrewRules(agentName: string) {
    return `# Rules for ${agentName}'s crew\n`;
}

export const standaloneTaskRule =
    'When you start a standalone crew Task, its title and opening are the status update people see. Use a short action title naming the work, like “Check late shipments” or “Verify backups”. Open with one plain sentence about what you’re doing and why it matters. Keep dates and run IDs out of both. For detailed work, leave a blank line before the crew instructions, dates and IDs. Use normal word spacing throughout. Preserve the original facts, scope, limits and links.';

export const starterHausRules = `# Haus rules

These rules apply to every Captain and Task on this Server.

## Task titles and previews

${standaloneTaskRule}
`;
