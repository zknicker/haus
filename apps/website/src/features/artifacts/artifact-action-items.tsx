import { Dropdown, Label, Separator } from '@heroui/react';
import { Fragment } from 'react';
import { Icon } from '../../components/ui/icon.tsx';
import { opensPlace } from '../../hooks/desktop-tabs/tab-open-gesture.ts';
import type { ArtifactAction } from './artifact-actions.ts';

export function artifactActionItems(actions: readonly ArtifactAction[]) {
    return actions.map((action, index) => (
        <Fragment key={action.id}>
            {index > 0 && actions[index - 1]?.group !== action.group ? (
                <Separator key={`${action.id}-separator`} />
            ) : null}
            <Dropdown.Item
                {...(action.id === 'open' ? opensPlace : {})}
                id={action.id}
                textValue={action.label}
                variant={action.danger ? 'danger' : undefined}
            >
                <Icon aria-hidden="true" icon={action.icon} size={16} />
                <Label>{action.label}</Label>
            </Dropdown.Item>
        </Fragment>
    ));
}
