export function syncEvalHumanIdentity(trpc, serverId) {
    return trpc('member.syncIdentity', {
        name: 'Haus Evaluator',
        serverId,
    });
}
