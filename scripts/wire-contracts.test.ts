import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Glob } from 'bun';
import * as z from 'zod';
import protocol from '../packages/haus-api/computer-protocol.json' with { type: 'json' };
import * as api from '../packages/haus-api/src/index.ts';

const schemas = Object.entries(api)
    .flatMap(([name, value]) =>
        value instanceof z.ZodType
            ? [{ name, shape: z.toJSONSchema(value, { io: 'input', unrepresentable: 'any' }) }]
            : []
    )
    .sort((a, b) => (a.name < b.name ? -1 : 1));

const otherWires = /^(?:agentRuntime|artifact|runner|runtime|voice)/u;

const strictByDesign = {
    'agent-cli': [
        'agentSelfProfileUpdateInputSchema',
        'agentTriggerUpdateInputSchema',
        'githubTriggerEventSchema',
        'githubTriggerEventsSchema',
        'githubTriggerPreviewInputSchema',
    ],
    computer: [
        'agentRuntimeBrowserConnectionSchema',
        'agentRuntimeBrowserSettingsSchema',
        'agentRuntimeSaveBrowserSettingsSchema',
        'agentSkillImportRecordSchema',
        'computerDiskStatusSchema',
        'computerSecretItemSchema',
        'invocationPayloadReferenceSchema',
        'onePasswordVaultSchema',
        'reportedCheckoutSchema',
        'usageOverviewSchema',
    ],
    runner: [
        'agentMcpInvocationSchema',
        'editorCommandSchema',
        'invocationOperationSchema',
        'invocationPayloadReferenceSchema',
        'patchCommandSchema',
    ],
};

test('a changed Computer frame bumps the protocol version', () => {
    const source = sourceFiles('computer').join('\n');
    const frames = schemas.filter(({ name, shape }) => {
        const types = frameTypes(shape);
        const spoken = types.every((type) =>
            new RegExp(`\\btype(?::| [!=]==) '${type}'`, 'u').test(source)
        );
        return (
            types.length > 0 &&
            !otherWires.test(name) &&
            (spoken || new RegExp(`\\b${name}\\b`, 'u').test(source))
        );
    });
    const digest = createHash('sha256').update(JSON.stringify(frames)).digest('hex').slice(0, 16);

    expect(frames.map(({ name }) => name)).toContain('computerReportSchema');
    expect(
        protocol.frames,
        `A Computer frame changed. In computer-protocol.json, raise "version" and set "frames" to "${digest}".`
    ).toBe(digest);
});

test.each(['agent-cli', 'computer', 'runner'] as const)(
    'the %s accepts new fields in Server replies',
    (app) => {
        const parsed = new Set(sourceFiles(app).flatMap(parsedSchemas));
        const strict = schemas
            .filter(
                ({ name, shape }) =>
                    parsed.has(name) &&
                    frameTypes(shape).length === 0 &&
                    JSON.stringify(shape).includes('"additionalProperties":false')
            )
            .map(({ name }) => name);

        expect(
            strict,
            'Drop .strict() from a schema that parses a Server reply. List one here only if the app wrote the value itself or loosens it first.'
        ).toEqual(strictByDesign[app]);
    }
);

function parsedSchemas(file: string) {
    const imports = /^import (?:type )?\{([^}]*)\} from '@haus\/api';$/gmu;
    const imported = [...file.matchAll(imports)].flatMap(([, list]) => list?.match(/\w+/gu) ?? []);
    const body = file.replace(imports, '');
    return imported.filter((name) =>
        new RegExp(`(?<!typeof )\\b${name}\\b(?!\\.(?:shape|options))`, 'u').test(body)
    );
}

function sourceFiles(app: keyof typeof strictByDesign) {
    const root = join(import.meta.dir, '..', app === 'agent-cli' ? 'packages' : 'apps', app, 'src');
    return [...new Glob('**/*.ts').scanSync(root)]
        .filter((file) => !/\.test\.|\.fixture\.|test-server/u.test(file))
        .map((file) => readFileSync(join(root, file), 'utf8'));
}

function frameTypes(shape: z.core.JSONSchema.BaseSchema) {
    const options = [shape, ...(shape.oneOf ?? shape.anyOf ?? [])];
    return options.flatMap((option) => {
        const type = typeof option === 'object' ? option.properties?.type : undefined;
        return typeof type === 'object' && typeof type.const === 'string' ? [type.const] : [];
    });
}
