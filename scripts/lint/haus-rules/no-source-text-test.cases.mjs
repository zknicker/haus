import { noSourceTextTest } from './no-source-text-test.mjs';
import { testRule } from './rule-tester.mjs';

const sourceText = (path) => ({ data: { path }, messageId: 'sourceText' });

testRule('no-source-text-test', noSourceTextTest, {
    valid: [
        "const dir = await mkdtemp(join(tmpdir(), 'haus-'));\nconst text = await readFile(join(dir, 'login.json'), 'utf8');",
        "const text = readFileSync(join(import.meta.dir, 'fixtures', 'stream.jsonl'), 'utf8');",
        "const text = readFileSync(join(import.meta.dir, 'compaction.fixture.json'), 'utf8');",
        "const text = await Bun.file(new URL('./fixtures/claude.json', import.meta.url)).text();",
        `const migrations = join(import.meta.dir, '../drizzle');\nconst sql = await readFile(join(migrations, \`\${tag}.sql\`), 'utf8');`,
        "const text = readFileSync(join(import.meta.dir, name), 'utf8');",
        "function read(root) { return readFileSync(join(root, 'package.json'), 'utf8'); }",
        "const asset = readFileSync(join(import.meta.dir, 'logo.png'));",
    ],
    invalid: [
        {
            code: "const css = readFileSync(join(import.meta.dir, 'default-theme.css'), 'utf8');",
            errors: [sourceText('default-theme.css')],
        },
        {
            code: "const css = await Bun.file(new URL('./haus-ghost.css', import.meta.url)).text();",
            errors: [sourceText('./haus-ghost.css')],
        },
        {
            code: "const spec = readFileSync(fileURLToPath(new URL('../openapi.yaml', import.meta.url)), 'utf8');",
            errors: [sourceText('../openapi.yaml')],
        },
        {
            code: "const source = fs.readFileSync(path.join(__dirname, '../src/server.ts'), 'utf8');",
            errors: [sourceText('../src/server.ts')],
        },
        {
            code: [
                "const stylesDir = join(import.meta.dir, '..', 'styles');",
                "const theme = readFileSync(join(stylesDir, 'default-theme.css'), 'utf8');",
            ].join('\n'),
            errors: [sourceText('default-theme.css')],
        },
        {
            code: [
                "const root = join(import.meta.dir, '..');",
                "test('a', async () => { expect(await readFile(join(root, 'package.json'), 'utf8')).toContain('x'); });",
            ].join('\n'),
            errors: [sourceText('package.json')],
        },
        {
            code: [
                "const repoRoot = () => resolve(import.meta.dirname, '../..');",
                "const workflow = readFileSync(join(repoRoot(), '.github/workflows/quality.yml'), 'utf8');",
            ].join('\n'),
            errors: [sourceText('.github/workflows/quality.yml')],
        },
        {
            code: `const readme = await readFile(\`\${process.cwd()}/docs/README.md\`, 'utf8');`,
            errors: [sourceText('/docs/README.md')],
        },
    ],
});
