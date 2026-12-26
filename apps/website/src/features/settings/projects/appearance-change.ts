import type { ProjectAppearance } from '../../chats/project-appearance-fields.tsx';

export function appearanceChange(shown: ProjectAppearance, next: ProjectAppearance) {
    return {
        ...(next.color === shown.color ? {} : { color: next.color }),
        ...(next.icon === shown.icon ? {} : { icon: next.icon }),
    };
}
