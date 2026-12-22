import { expect, test } from 'bun:test';
import { MemoryRouter } from 'react-router-dom';
import type { ServerDetail } from '../../../lib/haus-server.tsx';
import { renderWithTrpc } from '../../../test-support/trpc-test-provider.tsx';
import { testAgent } from '../agent.fixture.ts';
import { CaptainProfileForm } from './captain-profile-form.tsx';

const owner: ServerDetail = {
    avatarGenerationAvailable: false,
    channels: [],
    displayName: 'Haus HQ',
    id: 'server_one',
    role: 'owner',
    slug: 'haus-hq',
    viewerUserId: 'user_one',
};

const agent = testAgent({ description: 'Keeps the docs honest.', displayName: 'Marlow' });

function render(server: ServerDetail) {
    return renderWithTrpc(
        <MemoryRouter>
            <CaptainProfileForm
                agent={agent}
                onClose={() => undefined}
                onDeleted={() => undefined}
                server={server}
            />
        </MemoryRouter>
    );
}

test('an Owner edits the name and description, saves them, and can delete the Captain', () => {
    const markup = render(owner);

    expect(markup).toContain('aria-label="Upload Captain photo"');
    expect(markup).toContain('aria-label="Name"');
    expect(markup).toContain('value="Marlow"');
    expect(markup).toMatch(/<button[^>]*aria-labelledby="[^"]*-label [^"]*-value"/u);
    expect(markup).toContain('Keeps the docs honest.');
    for (const row of ['Description', 'Color', 'Project', 'Machine', 'Model', 'Created']) {
        expect(markup).toContain(`>${row}</span>`);
    }
    expect(markup).toContain('>Save</button>');
    expect(markup).toContain('>Delete Captain</button>');
});

test('a Member reads the profile as facts, with nothing to save or delete', () => {
    const markup = render({ ...owner, role: 'member' });

    expect(markup).not.toContain('aria-label="Name"');
    expect(markup).not.toContain('<button');
    expect(markup).toContain('Marlow');
    expect(markup).toContain('Keeps the docs honest.');
    expect(markup).not.toContain('>Save</button>');
    expect(markup).not.toContain('Delete Captain');
});
