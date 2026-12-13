export const avatarRoutePrefix = '/api/avatars';

export function avatarUrlFor(avatarId: null | string) {
    return (avatarId ? `${avatarRoutePrefix}/${avatarId}` : null) satisfies null | string;
}

export function absoluteAvatarUrlFor(avatarId: null | string, appOrigin: string) {
    const path = avatarUrlFor(avatarId);
    return (path ? new URL(path, appOrigin).toString() : null) satisfies null | string;
}
