import { Button, Tooltip } from '@heroui/react';
import { PencilEdit02Icon } from '@hugeicons-pro/core-stroke-rounded';
import { useNavigate } from 'react-router-dom';
import { Icon } from '../../components/ui/icon.tsx';
import { homeRoute } from '../servers/server-routes.ts';
import { requestHomePromptFocus } from './home-prompt-focus.ts';

export function CaptainNewTaskButton({ captainId, slug }: { captainId: string; slug: string }) {
    const navigate = useNavigate();
    return (
        <Tooltip>
            <Button
                aria-label="New task"
                isIconOnly
                onPress={() => {
                    navigate(homeRoute(slug, captainId));
                    requestHomePromptFocus();
                }}
                size="sm"
                variant="ghost"
            >
                <Icon aria-hidden="true" icon={PencilEdit02Icon} size={16} />
            </Button>
            <Tooltip.Content>New task</Tooltip.Content>
        </Tooltip>
    );
}
