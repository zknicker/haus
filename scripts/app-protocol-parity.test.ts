import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { appProtocolHeaders, appProtocolVersion } from '../packages/haus-api/src/app-protocol.ts';

const swift = readFileSync(
    join(import.meta.dir, '../apps/ios-swift/Sources/HausTransport/AppConfig.swift'),
    'utf8'
);

test('the iPhone app declares the same App protocol as the Server', () => {
    const declared = (name: string) =>
        swift.match(new RegExp(`static let ${name} = "?([^"\\n]+)"?`, 'u'))?.[1];

    expect(declared('version'), 'Bump HausAppProtocol.version with appProtocolVersion').toBe(
        String(appProtocolVersion)
    );
    expect(declared('productVersionHeader')).toBe(appProtocolHeaders.productVersion);
    expect(declared('protocolVersionHeader')).toBe(appProtocolHeaders.protocolVersion);
});
