import { expect, test } from 'bun:test';
import type { ComputerUseReadiness } from '@haus/api';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createTRPCQueryUtils } from '@trpc/react-query';
import { observable } from '@trpc/server/observable';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { CaptainAvatars } from './captain-avatars.tsx';
import { ComputerAccessSection } from './computer-access-section.tsx';
import { ComputerUsePermissions } from './computer-use-permissions.tsx';

const serverId = 'srv_devices';
const computerId = 'cmp_devicestudio0000';
const sharedSentence = 'Every Captain on this Server can run tools on this Mac.';
const computerUseSentence = 'Captains can see the screen and use apps while this Mac is unlocked.';

test('Access is the #access target with a Shared and a Computer use switch, and never says home', () => {
    const html = render(<Access />, {});

    expect(html).toMatch(/<section id="access"/u);
    expect(switchOf(html, 'Shared')).toContain('role="switch"');
    expect(switchOf(html, 'Shared')).not.toContain('data-selected="true"');
    expect(switchOf(html, 'Computer use')).toContain('role="switch"');
    expect(switchOf(html, 'Computer use')).not.toContain('data-selected="true"');
    expect(html).not.toContain('data-slot="select"');
    expect(html).not.toMatch(/home/iu);
});

test('the descriptions stay the same whatever the value', () => {
    const off = render(<Access />, {});
    const on = render(<Access />, { agentAccessScope: 'shared', computerUseEnabled: true });
    expect(switchOf(on, 'Shared')).toContain('data-selected="true"');
    expect(switchOf(on, 'Computer use')).toContain('data-selected="true"');
    for (const sentence of [sharedSentence, computerUseSentence]) {
        expect(off).toContain(sentence);
        expect(on).toContain(sentence);
    }
});

test('only the attacher can turn Shared or computer use on; a steward can turn both off', () => {
    const steward = render(<Access />, { canChangeAgentAccess: true });
    expect(disabled(steward, 'Shared')).toBe(true);
    expect(disabled(steward, 'Computer use')).toBe(true);

    const widened = render(<Access />, {
        agentAccessScope: 'shared',
        canChangeAgentAccess: true,
        computerUseEnabled: true,
    });
    expect(disabled(widened, 'Shared')).toBe(false);
    expect(disabled(widened, 'Computer use')).toBe(false);

    const attacher = render(<Access />, {
        canChangeAgentAccess: true,
        canEnableComputerUse: true,
        canShareAgentAccess: true,
    });
    expect(attacher).toContain('Live view');
    expect(attacher).toContain('Check setup');
    expect(widened).not.toContain('Check setup');
    expect(disabled(attacher, 'Shared')).toBe(false);
    expect(disabled(attacher, 'Computer use')).toBe(false);

    const member = render(<Access />, {
        agentAccessScope: 'shared',
        canChangeComputerUse: false,
        computerUseEnabled: true,
    });
    expect(disabled(member, 'Shared')).toBe(true);
    expect(disabled(member, 'Computer use')).toBe(true);
});

test('a device that is not a Mac has Shared but no computer use', () => {
    const html = render(<Access />, { operatingSystem: 'linux' });
    expect(html).toContain('Every Captain on this Server can run tools on this device.');
    expect(html).not.toContain('Computer use');
});

test('the avatar stack shows four Captains and counts the rest', () => {
    const captains = ['Ash', 'Cove', 'Ink', 'Pike', 'Wren', 'Zed'].map((name) => ({
        avatarUrl: null,
        displayName: name,
        id: `agt_${name.toLowerCase()}`,
    }));
    const html = renderToStaticMarkup(<CaptainAvatars captains={captains} />);
    expect(html.match(/role="img"/gu)).toHaveLength(4);
    expect(html).toContain('aria-label="Captains with access: Ash, Cove, Ink, Pike, Wren, Zed"');
    expect(html).not.toMatch(/tabindex="0"/u);
    expect(html.match(/tabindex="-1"/gu)).toHaveLength(4);
    expect(html).toContain('+2');
});

test('macOS permissions lists only the missing permission, with setup steps off the page', () => {
    const granted = render(<Permissions readiness={readiness('granted')} />, {});
    expect(granted).toBe('');

    const denied = render(<Permissions readiness={readiness('denied')} />, {});
    expect(denied).toContain('Allow Haus Computer to record the screen.');
    expect(denied).not.toContain('System &amp; App Protection Override');
    expect(denied).not.toContain('data-slot="badge"');
    expect(denied).toContain('View steps');
    expect(denied).not.toContain('Copy path');
    expect(denied).not.toContain('Check again');
    expect(denied).not.toContain('Screen Sharing');
});

test('moved permissions say why macOS asks again, and an old Computer asks for an update', () => {
    const moved = render(
        <Permissions readiness={{ ...readiness('denied'), permissionsMoved: true }} />,
        {}
    );
    expect(moved).toContain('Haus Computer is an app now, so macOS asks again.');

    const missing = render(
        <Permissions readiness={{ ...readiness('denied'), installed: false }} />,
        {}
    );
    expect(missing).toContain('Update Haus Computer on this Mac.');
    expect(missing).not.toContain('Open Settings');
});

function Access() {
    return <ComputerAccessSection computerId={computerId} serverId={serverId} />;
}

function Permissions({ readiness }: { readiness: ComputerUseReadiness }) {
    return (
        <ComputerUsePermissions
            online
            computerId={computerId}
            deviceName="Studio Mac"
            onOpenChange={() => undefined}
            openId={null}
            readiness={readiness}
            serverId={serverId}
        />
    );
}

function switchOf(html: string, label: string) {
    return (
        html
            .split('data-slot="switch"')
            .slice(1)
            .find((chunk) => chunk.includes(`aria-label="${label}"`)) ?? ''
    );
}

function disabled(html: string, label: string) {
    return switchOf(html, label).includes('data-disabled="true"');
}

function readiness(screenRecording: 'denied' | 'granted') {
    return {
        accessibility: 'granted',
        installed: true,
        macosVersion: '27.3',
        screenRecording,
        version: '1.3.1',
    } as const;
}

function render(ui: React.ReactElement, overrides: Record<string, unknown>) {
    const queryClient = new QueryClient({
        defaultOptions: {
            queries: { retry: false, retryOnMount: false, staleTime: Number.POSITIVE_INFINITY },
        },
    });
    const client = hausTrpc.createClient({
        links: [() => () => observable(() => () => undefined)],
    });
    const utils = createTRPCQueryUtils({ client, queryClient });
    utils.computer.list.setData({ serverId }, [
        {
            agentAccessScope: 'private',
            canChangeAgentAccess: false,
            canChangeComputerUse: true,
            canEnableComputerUse: false,
            canShareAgentAccess: false,
            computerUseChangedAt: null,
            computerUseEnabled: false,
            health: 'healthy',
            id: computerId,
            name: 'Studio Mac',
            operatingSystem: 'darwin',
            reportedInventory: { name: 'Studio Mac', runtimes: [] },
            ...overrides,
        },
    ] as never);
    utils.computer.desktopActivity.setData({ computerId, serverId }, { commands: [] });
    return renderToStaticMarkup(
        <QueryClientProvider client={queryClient}>
            <hausTrpc.Provider client={client} queryClient={queryClient}>
                <MemoryRouter>{ui}</MemoryRouter>
            </hausTrpc.Provider>
        </QueryClientProvider>
    );
}

test('the Screen & input heading offers lock details only for a reported delay', () => {
    const label = 'aria-label="Lock Screen details"';
    expect(render(<Access />, { computerUseEnabled: true })).not.toContain(label);
    for (const passwordDelaySeconds of [0, 300]) {
        const reportedInventory = {
            name: 'Studio Mac',
            runtimes: [],
            computerUse: { ...readiness('granted'), passwordDelaySeconds },
        };
        expect(render(<Access />, { computerUseEnabled: true, reportedInventory })).toContain(
            label
        );
        expect(render(<Access />, { computerUseEnabled: false, reportedInventory })).toContain(
            label
        );
    }
});
