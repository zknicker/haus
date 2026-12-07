import { expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import {
    closeCaptainProfile,
    openCaptainProfile,
    useCaptainProfileTarget,
} from './captain-profile-store.ts';

function Target() {
    const target = useCaptainProfileTarget();
    return <output>{`${target.agentId ?? 'none'}:${target.open ? 'open' : 'closed'}`}</output>;
}

test('opening a profile shows that Captain, and closing keeps it for the exit animation', () => {
    openCaptainProfile('agt_marlow');
    expect(renderToStaticMarkup(<Target />)).toContain('agt_marlow:open');

    closeCaptainProfile();
    expect(renderToStaticMarkup(<Target />)).toContain('agt_marlow:closed');

    openCaptainProfile('agt_tiny');
    expect(renderToStaticMarkup(<Target />)).toContain('agt_tiny:open');
});
