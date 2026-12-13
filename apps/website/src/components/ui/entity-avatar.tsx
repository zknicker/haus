import { Avatar } from '@heroui/react';
import * as React from 'react';

export type EntityAvatarSize = 'lg' | 'md' | 'sm';

export interface EntityAvatarProps {
    className?: string;
    name: string;
    size?: EntityAvatarSize | number;
    src?: string | null;
}

export const EntityAvatar = React.memo(function EntityAvatar({
    className,
    name,
    size = 'md',
    src,
}: EntityAvatarProps) {
    const exact = typeof size === 'number';
    const preset = exact ? exactSizePreset(size) : size;

    return (
        <Avatar
            className={className}
            key={src ?? ''}
            size={preset}
            style={
                exact
                    ? {
                          borderRadius: identityMarkRadius(size),
                          fontSize: Math.max(8, Math.round(size * 0.42)),
                          height: size,
                          width: size,
                      }
                    : undefined
            }
        >
            {src ? <Avatar.Image alt={`${name} avatar`} src={src} /> : null}
            <Avatar.Fallback>{getEntityInitials(name)}</Avatar.Fallback>
        </Avatar>
    );
});

export function identityMarkRadius(size: number) {
    return `calc(var(--radius) * ${size / 16})`;
}

function exactSizePreset(size: number) {
    if (size >= 48) {
        return 'lg' satisfies EntityAvatarSize;
    }
    if (size > 32) {
        return 'md' satisfies EntityAvatarSize;
    }
    return 'sm' satisfies EntityAvatarSize;
}

export function getEntityInitials(name: string) {
    const parts = name
        .trim()
        .split(/\s+/)
        .filter((part) => part.length > 0);

    if (parts.length === 0) {
        return '?';
    }

    if (parts.length === 1) {
        return parts[0]?.slice(0, 2).toUpperCase() ?? '?';
    }

    return `${parts[0]?.[0] ?? ''}${parts.at(-1)?.[0] ?? ''}`.toUpperCase();
}
