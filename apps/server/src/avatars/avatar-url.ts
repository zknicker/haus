export const avatarRoutePrefix = '/api/avatars';

export function avatarUrlFor(avatarId: null | string): null | string {
    return avatarId ? `${avatarRoutePrefix}/${avatarId}` : null;
}

export function absoluteAvatarUrlFor(avatarId: null | string, appOrigin: string): null | string {
    const path = avatarUrlFor(avatarId);
    return path ? new URL(path, appOrigin).toString() : null;
}
