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
const accessSelect = /<button[^>]*aria-label="Access"[^>]*>/u;
const computerUseSelect = /<button[^>]*aria-label="Computer use"[^>]*>/u;

test('Access is the #access target with an Access and a Computer use select, and never says home', () => {
    const html = render(<Access />, {});

    expect(html).toMatch(/<section id="access"/u);
    expect(html).toMatch(accessSelect);
    expect(html).toMatch(computerUseSelect);
    expect(html).toContain('>Private<');
    expect(html).toContain('>Don’t allow<');
    expect(html).not.toContain('Captains that can run tools');
    expect(html).not.toMatch(/home/iu);
});

test('each row says what its value means', () => {
    const off = render(<Access />, {});
    expect(off).toContain('Only Captains and Tasks whose Machine is this Mac run tools on it.');
    expect(off).toContain('No agent can see the screen or use apps here.');

    const on = render(<Access />, { agentAccessScope: 'shared', computerUseEnabled: true });
    expect(on).toContain('>Shared<');
    expect(on).toContain('>Allow<');
    expect(on).toContain('Every Captain on this Server can run tools on this Mac.');
    expect(on).toContain('Agents that run tools here can see the screen and use apps.');
});

test('only the attacher can widen Access or allow computer use; a steward can narrow both', () => {
    const steward = render(<Access />, { canChangeAgentAccess: true });
    expect(disabled(steward, accessSelect)).toBe(true);
    expect(disabled(steward, computerUseSelect)).toBe(true);

    const widened = render(<Access />, {
        agentAccessScope: 'shared',
        canChangeAgentAccess: true,
        computerUseEnabled: true,
    });
    expect(disabled(widened, accessSelect)).toBe(false);
    expect(disabled(widened, computerUseSelect)).toBe(false);

    const attacher = render(<Access />, {
        canChangeAgentAccess: true,
        canEnableComputerUse: true,
        canShareAgentAccess: true,
    });
    expect(disabled(attacher, accessSelect)).toBe(false);
    expect(disabled(attacher, computerUseSelect)).toBe(false);

    const member = render(<Access />, {
        agentAccessScope: 'shared',
        canChangeComputerUse: false,
        computerUseEnabled: true,
    });
    expect(disabled(member, accessSelect)).toBe(true);
    expect(disabled(member, computerUseSelect)).toBe(true);
});

test('a device that is not a Mac has Access but no computer use', () => {
    const html = render(<Access />, { operatingSystem: 'linux' });
    expect(html).toContain('Only Captains and Tasks whose Machine is this device run tools on it.');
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
    expect(denied).toContain('macOS permissions');
    expect(denied).toContain('Screen &amp; System Audio Recording');
    expect(denied).not.toContain('System &amp; App Protection Override');
    expect(denied).toMatch(/item-card__description[^>]*>Not granted</u);
    expect(denied).not.toContain('data-slot="badge"');
    expect(denied).toContain('Open Settings');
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
            computerId={computerId}
            deviceName="Studio Mac"
            onOpenChange={() => undefined}
            openId={null}
            readiness={readiness}
            serverId={serverId}
        />
    );
}

function disabled(html: string, trigger: RegExp) {
    return /\sdisabled=""/u.test(html.match(trigger)?.[0] ?? '');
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
