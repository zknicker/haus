const MOVED_TASK_VERBS = new Map([
    ['claim', 'haus claim'],
    ['unassign', 'haus claim unassign'],
    ['unclaim', 'haus claim release'],
]);

export function movedTaskVerbHint(groupName: string, name: string | undefined): string | undefined {
    const replacement = groupName === 'task' && name ? MOVED_TASK_VERBS.get(name) : undefined;
    if (!replacement) {
        return;
    }
    return `Claims moved: use \`${replacement} --target <target> --number <n>\`. \`haus task\` is now Tasks.`;
}
