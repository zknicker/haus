import { ItemCard, ItemCardGroup } from '@heroui-pro/react';
import { Separator } from '@heroui/react';
import { SettingsFact } from '../layout/settings-text.tsx';
import { ConnectionSection } from './connection-section.tsx';
import type { McpConnection } from './mcp-server-shared.ts';

export function McpConnectionFacts({ connection }: { connection: McpConnection }) {
    return (
        <ConnectionSection title="Information">
            <ItemCardGroup>
                <ItemCard>
                    <ItemCard.Content>
                        <ItemCard.Title>Server</ItemCard.Title>
                    </ItemCard.Content>
                    <ItemCard.Action className="min-w-0 shrink">
                        <SettingsFact className="block truncate font-mono" title={connection.url}>
                            {connection.url}
                        </SettingsFact>
                    </ItemCard.Action>
                </ItemCard>
                <Separator />
                <ItemCard>
                    <ItemCard.Content>
                        <ItemCard.Title>Sign-in</ItemCard.Title>
                    </ItemCard.Content>
                    <ItemCard.Action>
                        <SettingsFact>{signInLabels[connection.auth]}</SettingsFact>
                    </ItemCard.Action>
                </ItemCard>
            </ItemCardGroup>
        </ConnectionSection>
    );
}

const signInLabels: Record<McpConnection['auth'], string> = {
    headers: 'Headers',
    none: 'None',
    oauth: 'OAuth',
};
