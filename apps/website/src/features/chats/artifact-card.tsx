import type { WidgetArtifactProps } from '@haus/api/widgets/artifact';
import { ItemCard } from '@heroui-pro/react';
import { ArrowRight01Icon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../components/ui/icon.tsx';
import { opensPlace } from '../../hooks/desktop-tabs/tab-open-gesture.ts';
import { ArtifactFileIcon } from '../artifacts/icons/artifact-file-icon.tsx';
import { artifactFileKind } from '../artifacts/icons/artifact-file-kind.ts';
import { pageCardTitle, pageFileName } from './artifact-fences.ts';
import { useArtifactPanelOpen } from './artifact-panel-context.tsx';
import type { DrivePageTarget } from './haus-resource-link.ts';

export const messageObjectCardClassName =
    'item-card--message-object w-full max-w-(--chat-card-width) text-left';

export function WidgetArtifactCard({ props }: { props: WidgetArtifactProps }) {
    const openArtifactPanel = useArtifactPanelOpen();
    const fileName = pageFileName(props);
    const title = pageCardTitle(props);
    const kind = artifactFileKind({ content_type: '', filename: fileName });
    const description = title === fileName ? 'Page' : `Page · ${fileName}`;
    const body = (
        <>
            <ArtifactFileIcon kind={kind} />
            <ItemCard.Content>
                <ItemCard.Title>{title}</ItemCard.Title>
                <ItemCard.Description>{description}</ItemCard.Description>
            </ItemCard.Content>
        </>
    );

    if (!openArtifactPanel) {
        return (
            <ItemCard className={messageObjectCardClassName} variant="transparent">
                {body}
            </ItemCard>
        );
    }

    return (
        <ItemCard<'button'>
            className={messageObjectCardClassName}
            data-testid="artifact-card"
            render={(cardProps) => (
                <button
                    {...cardProps}
                    {...opensPlace}
                    aria-label={`Open ${title}`}
                    onClick={() => openArtifactPanel(pageCardTarget(props), title)}
                    type="button"
                />
            )}
            variant="transparent"
        >
            {body}
            <ItemCard.Action>
                <Icon aria-hidden className="text-muted size-4" icon={ArrowRight01Icon} />
            </ItemCard.Action>
        </ItemCard>
    );
}

export function pageCardTarget(props: WidgetArtifactProps) {
    const target: DrivePageTarget = props.revision
        ? { kind: 'drivePage', path: props.path, revisionId: props.revision }
        : { kind: 'drivePage', path: props.path };
    return target;
}
