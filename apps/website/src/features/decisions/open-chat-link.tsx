import { Link } from '@heroui/react';
import { ArrowUpRight01Icon } from '@hugeicons-pro/core-stroke-rounded';
import { useNavigate } from 'react-router-dom';
import { Icon } from '../../components/ui/icon.tsx';
import { opensPlace } from '../../hooks/desktop-panes/open-gesture.ts';

export function OpenChatLink({ href }: { href: string }) {
    const navigate = useNavigate();
    return (
        <Link
            {...opensPlace}
            className="text-muted shrink-0 text-base"
            onPress={() => navigate(href)}
        >
            Open chat
            <Icon aria-hidden="true" icon={ArrowUpRight01Icon} size={14} />
        </Link>
    );
}
