import { expect, test } from 'bun:test';
import manifest from '../haus-agent.json' with { type: 'json' };
import { hausAgentVersion } from './haus-agent-version.ts';

test('exports the release-owned Haus Agent version', () => {
    expect(hausAgentVersion).toBe(manifest.version);
    expect(hausAgentVersion).toMatch(/^\d+\.\d+\.\d+$/u);
});
