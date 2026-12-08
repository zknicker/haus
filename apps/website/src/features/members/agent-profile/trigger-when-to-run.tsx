import { ItemCard, ItemCardGroup } from '@heroui-pro/react';
import { CodeBlock } from '@heroui-pro/react/code-block';
import { Button, Tooltip } from '@heroui/react';
import { InformationCircleIcon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../../components/ui/icon.tsx';
import { SettingsFact } from '../../settings/layout/settings-text.tsx';
import type { TriggerKindOption } from './agent-trigger-model.ts';

export function TriggerWhenToRun({ kind, url }: { kind: TriggerKindOption; url: string }) {
    return (
        <ItemCardGroup variant="transparent">
            <ItemCardGroup.Header>
                <ItemCardGroup.Title>When to run</ItemCardGroup.Title>
            </ItemCardGroup.Header>
            <ItemCardGroup className="overflow-hidden">
                <ItemCard>
                    <ItemCard.Content className="shrink-0 basis-auto">
                        <div className="flex items-center gap-0.5">
                            <ItemCard.Title>URL</ItemCard.Title>
                            <Tooltip delay={0}>
                                <Button
                                    aria-label="About this trigger's URL"
                                    isIconOnly
                                    size="sm"
                                    type="button"
                                    variant="ghost"
                                >
                                    <Icon icon={InformationCircleIcon} size={14} />
                                </Button>
                                <Tooltip.Content placement="top">
                                    {`${kind.label}: ${kind.description}.`} Send the Trigger’s
                                    secret as a bearer token; the request body arrives as the fire’s
                                    payload.
                                </Tooltip.Content>
                            </Tooltip>
                        </div>
                    </ItemCard.Content>
                    <ItemCard.Action className="flex min-w-0 shrink items-center gap-1">
                        <SettingsFact className="min-w-0 truncate font-mono" title={url}>
                            {url}
                        </SettingsFact>
                        <CodeBlock.CopyButton aria-label="Copy trigger URL" code={url} />
                    </ItemCard.Action>
                </ItemCard>
            </ItemCardGroup>
        </ItemCardGroup>
    );
}
