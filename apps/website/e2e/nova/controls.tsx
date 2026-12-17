import { ItemCard, PressableFeedback } from '@heroui-pro/react';
import { Button, Switch } from '@heroui/react';
import { ArrowRight01Icon, LaptopIcon } from '@hugeicons-pro/core-stroke-rounded';
import { HugeiconsIcon } from '@hugeicons/react';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../../src/styles/global.css';

function References() {
    const [count, setCount] = useState(0);
    return (
        <div
            className="bg-surface text-foreground"
            style={{ display: 'grid', gap: 60, justifyItems: 'center', padding: 64 }}
        >
            <Button onPress={() => setCount((previous) => previous + 1)}>Continue</Button>
            <Button isDisabled>Continue</Button>
            <Switch aria-label="Notify when needed" defaultSelected>
                <Switch.Content>
                    <Switch.Control>
                        <Switch.Thumb />
                    </Switch.Control>
                </Switch.Content>
            </Switch>
            <div style={{ width: 360 }}>
                <DeviceLink />
            </div>
            <output aria-label="Invocations">{count}</output>
        </div>
    );
}

function DeviceLink() {
    return (
        <ItemCard<'a'>
            className="relative w-full cursor-(--cursor-interactive) overflow-hidden text-left"
            render={({ children, ...props }) => (
                <a {...props} href="#device">
                    {children}
                </a>
            )}
        >
            <PressableFeedback.Highlight />
            <ItemCard.Icon>
                <HugeiconsIcon icon={LaptopIcon} size={16} />
            </ItemCard.Icon>
            <ItemCard.Content>
                <ItemCard.Title>Studio Mac</ItemCard.Title>
                <ItemCard.Description>Last active just now</ItemCard.Description>
            </ItemCard.Content>
            <ItemCard.Action>
                <div className="flex items-center gap-2">
                    <span className="text-muted text-sm tabular-nums">v4.1.0</span>
                    <HugeiconsIcon icon={ArrowRight01Icon} size={16} />
                </div>
            </ItemCard.Action>
        </ItemCard>
    );
}

const parent = document.getElementById('controls');
if (parent) {
    createRoot(parent).render(<References />);
}
