import { expect, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createTRPCQueryUtils } from '@trpc/react-query';
import { observable } from '@trpc/server/observable';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { ComputerDetail } from './computer-detail.tsx';

const serverId = 'srv_devices';
const computerId = 'cmp_devicestudio0000';
const title = 'Allow Haus Computer to record the screen.';

test('one setup action appears below the switch when screen recording is denied', () => {
    const html = renderDevice({ computerUseEnabled: true, screenRecording: 'denied' });
    expect(html).toContain(title);
    expect(html.match(/>View steps<\/button>/gu)).toHaveLength(1);
    expect(html.indexOf('aria-label="Computer use"')).toBeLessThan(html.indexOf(title));
    expect(html).not.toContain('Open Settings');
});

test('computer use off hides the warning and the macOS permissions section', () => {
    const html = renderDevice({ computerUseEnabled: false, screenRecording: 'denied' });
    expect(html).not.toContain(title);
    expect(html).not.toContain('View steps');
    expect(html).not.toContain('Open Settings');
});

test('a Mac with every permission is quiet', () => {
    const html = renderDevice({ computerUseEnabled: true, screenRecording: 'granted' });
    expect(html).not.toContain(title);
    expect(html).not.toContain('View steps');
});

test('a permission macOS could not check offers instructions without claiming a denial', () => {
    const html = renderDevice({ computerUseEnabled: true, screenRecording: 'unknown' });
    expect(html).not.toContain(title);
    expect(html).toContain('View steps');
    expect(html).toContain('Couldn’t check');
});

test('the selected Mac offers one local action for control before recording', () => {
    const html = renderDevice({
        computerUseEnabled: true,
        screenRecording: 'denied',
        accessibility: 'denied',
        local: true,
    });
    expect(html).toContain('Allow Haus Computer to control this Mac.');
    expect(html).not.toContain(title);
    expect(html.match(/>Open Settings<\/button>/gu)).toHaveLength(1);
    expect(html).not.toContain('View steps');
});

test('a stale denial on an offline Mac waits for reconnection', () => {
    const html = renderDevice({
        computerUseEnabled: true,
        screenRecording: 'denied',
        offline: true,
    });
    expect(html).toContain('Permissions will update when this Mac reconnects.');
    expect(html).not.toContain(title);
    expect(html).not.toContain('View steps');
});

test('Device tools name each vault with its access and reserve changes for the Owner', () => {
    const base = {
        computerUseEnabled: false,
        screenRecording: 'granted' as const,
        showVaults: true,
    };
    const html = renderDevice({ ...base, owner: true });
    expect(html).toContain('Infrastructure');
    expect(html).toContain('Command-line secrets');
    expect(html).toContain('Browser autofill');
    expect(html).toContain('Actions for Subscriptions');
    expect(renderDevice(base)).not.toContain('Actions for Subscriptions');
    expect(renderDevice({ ...base, owner: true, offline: true })).not.toContain(
        'Actions for Subscriptions'
    );
});
function renderDevice(input: {
    owner?: boolean;
    showVaults?: boolean;
    local?: boolean;
    offline?: boolean;
    accessibility?: 'denied' | 'granted';
    computerUseEnabled: boolean;
    screenRecording: 'denied' | 'granted' | 'unknown';
}) {
    const queryClient = new QueryClient({
        defaultOptions: {
            queries: { retry: false, retryOnMount: false, staleTime: Number.POSITIVE_INFINITY },
        },
    });
    if (input.local) {
        queryClient.setQueryData(['desktop', 'local-computer-id', serverId], computerId);
    }
    const client = hausTrpc.createClient({
        links: [() => () => observable(() => () => undefined)],
    });
    const utils = createTRPCQueryUtils({ client, queryClient });
    utils.server.list.setData(undefined, [
        { id: serverId, role: input.owner ? 'owner' : 'admin' },
    ] as never);
    utils.computer.list.setData({ serverId }, [
        {
            agentAccessScope: 'private',
            canChangeComputerUse: true,
            canEnableComputerUse: true,
            canChangeAgentAccess: false,
            canShareAgentAccess: false,
            computerUseChangedAt: null,
            computerUseEnabled: input.computerUseEnabled,
            createdAt: '2026-11-20T10:00:00Z',
            health: input.offline ? 'offline' : 'healthy',
            id: computerId,
            lastConnectedAt: '2026-11-25T10:00:00Z',
            name: 'Studio Mac',
            operatingSystem: 'darwin',
            reportedInventory: {
                onePassword: input.showVaults
                    ? {
                          provider: '1password',
                          vaults: [
                              {
                                  vault: { id: 'a', name: 'Infrastructure' },
                                  use: 'commands',
                                  items: [],
                                  issue: null,
                              },
                              {
                                  vault: { id: 'b', name: 'Subscriptions' },
                                  use: 'browser',
                                  items: [],
                                  issue: null,
                              },
                          ],
                      }
                    : undefined,
                computerUse: {
                    accessibility: input.accessibility ?? 'granted',
                    installed: true,
                    macosVersion: '27.3',
                    screenRecording: input.screenRecording,
                    version: '1.3.1',
                },
                name: 'Studio Mac',
                runtimes: [],
            },
        },
    ] as never);
    utils.agent.list.setData({ serverId }, [] as never);
    utils.computer.desktopActivity.setData({ computerId, serverId }, { commands: [] });
    return renderToStaticMarkup(
        <QueryClientProvider client={queryClient}>
            <hausTrpc.Provider client={client} queryClient={queryClient}>
                <MemoryRouter>
                    <ComputerDetail
                        computerId={computerId}
                        onUpdatePreviewChange={() => undefined}
                        serverId={serverId}
                        serverSlug="devices"
                        updatePreview="live"
                    />
                </MemoryRouter>
            </hausTrpc.Provider>
        </QueryClientProvider>
    );
}
