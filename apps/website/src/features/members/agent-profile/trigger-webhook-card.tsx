import { CodeBlock } from '@heroui-pro/react/code-block';
import { Alert } from '@heroui/react';

export interface TriggerSecretReveal {
    curl: string;
    secret: string;
    url: string;
}

export interface TriggerMintedSecret extends TriggerSecretReveal {
    minted: 'created' | 'rotated';
    triggerId: string;
}

export function TriggerWebhookCard({ secret }: { secret: TriggerMintedSecret }) {
    return (
        <div className="grid gap-4" key={secret.secret} ref={bringIntoView}>
            <Alert status="accent">
                <Alert.Indicator />
                <Alert.Content>
                    <Alert.Title>Copy the secret now</Alert.Title>
                    <Alert.Description>
                        {secret.minted === 'rotated'
                            ? 'It is shown only this once, and the previous secret has stopped working.'
                            : 'It is shown only this once. Rotate the trigger to mint a new one if it leaks.'}
                    </Alert.Description>
                </Alert.Content>
            </Alert>
            <TriggerValueBlock code={secret.secret} label="Secret" />
            <TriggerValueBlock code={secret.curl} label="curl" language="shellscript" />
        </div>
    );
}

function bringIntoView(card: HTMLDivElement | null) {
    card?.scrollIntoView({ block: 'nearest' });
}

function TriggerValueBlock({
    code,
    label,
    language = 'plaintext',
}: {
    code: string;
    label: string;
    language?: string;
}) {
    return (
        <CodeBlock className="min-w-0">
            <CodeBlock.Header>
                <span className="text-muted text-sm">{label}</span>
                <CodeBlock.CopyButton aria-label={`Copy ${label}`} code={code} />
            </CodeBlock.Header>
            <CodeBlock.Code className="overflow-x-auto" code={code} language={language} />
        </CodeBlock>
    );
}
