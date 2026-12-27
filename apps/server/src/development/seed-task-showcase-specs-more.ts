import { edit, failedShell, grep, read, shell, think } from './seed-task-showcase-calls.ts';
import { developmentShowcaseFiles } from './seed-task-showcase-files.ts';
import { pullUrl, type ShowcaseTask, showcaseRepository } from './seed-task-showcase-specs.ts';
import { tool } from './seed-task-showcase-steps.ts';

const migration = 'apps/server/src/postgres/migrations/0141_attachment_bucket.sql';
const migrationTest = 'apps/server/test/attachment-bucket-migration.test.ts';

export const failedTask: ShowcaseTask = {
    captain: 'tiny',
    delivery: 'failed',
    entries: [
        {
            end: { seconds: 395, status: 'completed' },
            kind: 'run',
            minutesAgo: 140,
            replies: [
                {
                    at: 95,
                    content:
                        'The migration is written, but db:check fails on a stale schema snapshot. Regenerating the snapshot next, then I’ll open the PR.',
                },
                {
                    at: 390,
                    content: `Wrote the bucket migration and opened ${pullUrl(521)}. The schema check failed once on a stale snapshot; I regenerated it and it passes now.`,
                },
            ],
            steps: [
                read(
                    2,
                    'apps/server/src/attachments/attachment-root.ts',
                    'export interface AttachmentRoot {'
                ),
                grep(
                    9,
                    'artifact_bucket',
                    'apps/server/src',
                    'apps/server/src/artifacts/storage.ts:31'
                ),
                edit(40, migration, '', 'alter table attachments add column bucket text;'),
                failedShell(
                    70,
                    22,
                    'bun run db:check',
                    'Error: schema snapshot is out of date: attachments.bucket is missing from snapshot.json'
                ),
                shell(100, 31, 'bun run db:snapshot', 'Wrote snapshot.json'),
                shell(140, 27, 'bun run db:check', 'Schema matches the snapshot.'),
                shell(300, 60, 'gh pr create --fill', pullUrl(521)),
            ],
            summary: 'Wrote the attachment bucket migration and opened #521.',
        },
        {
            content: 'CI is red on the migration test. Can you take a look?',
            kind: 'owner',
            minutesAgo: 60,
        },
        {
            end: {
                error: 'API Error: 529 {"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}',
                failureKind: 'transport',
                seconds: 1200,
                status: 'failed',
            },
            kind: 'run',
            minutesAgo: 58,
            steps: [
                think(
                    1,
                    9,
                    'Reading the CI failure',
                    'The migration test times out rather than failing an assertion, so the backfill is probably scanning every attachment row in one statement.'
                ),
                read(12, migrationTest, "test('backfills the bucket for every attachment', …"),
                read(15, migration, 'update attachments set bucket = …'),
                edit(
                    60,
                    migration,
                    'update attachments set bucket',
                    'update attachments set bucket /* batched */'
                ),
                failedShell(
                    90,
                    1080,
                    `bun test ${migrationTest}`,
                    'error: Test "backfills the bucket for every attachment" timed out after 900000ms'
                ),
            ],
            summary: 'Ran out of time on the migration test.',
        },
    ],
    model: 'gpt-5.6-terra',
    pullRequest: {
        additions: 64,
        changedFiles: 4,
        checks: 'failing',
        deletions: 3,
        number: 521,
        review: 'none',
        state: 'open',
        title: 'Attachments: store the bucket on each row',
    },
    repo: showcaseRepository,
    title: 'Failed run: move attachments to the new bucket',
};

const catalog = 'apps/website/src/components/chats/channel-icon-catalog.generated.ts';

export const stoppedTask: ShowcaseTask = {
    captain: 'blippy',
    delivery: 'stopped',
    entries: [
        {
            end: { seconds: 260, status: 'completed' },
            kind: 'run',
            minutesAgo: 50,
            replies: [
                {
                    at: 255,
                    content: `Regenerated the channel icon catalog with the three new icons: ${pullUrl(527)}`,
                },
            ],
            steps: [
                read(2, catalog, 'export const channelIconCatalog = {'),
                shell(10, 180, 'bun run icons:generate', 'Generated 412 icons.'),
                shell(200, 50, 'gh pr create --fill', pullUrl(527)),
            ],
            summary: 'Regenerated the channel icon catalog and opened #527.',
        },
        {
            content:
                'Hold on, that touches 400 files. Close it and add only the three new icons by hand.',
            kind: 'owner',
            minutesAgo: 44,
        },
        {
            end: { seconds: 95, status: 'interrupted' },
            kind: 'run',
            minutesAgo: 43,
            steps: [
                shell(2, 6, 'gh pr close 527', '✓ Closed pull request zknicker/haus#527'),
                think(
                    10,
                    8,
                    'Adding three icons by hand',
                    'The generator rewrites every entry because the sort order changed upstream. Adding the three entries by hand keeps the diff to one file.'
                ),
                read(20, catalog, 'export const channelIconCatalog = {'),
                shell(30, null, 'bun run icons:generate -- --only rocket,leaf,anchor'),
            ],
            summary: 'Closed #527 and started adding three icons.',
        },
        {
            content: 'Stop for now, I want to settle the icon list with design first.',
            kind: 'owner',
            minutesAgo: 41,
        },
    ],
    model: 'gpt-5.6-sol',
    pullRequest: {
        additions: 1240,
        changedFiles: 412,
        checks: 'passing',
        deletions: 1198,
        number: 527,
        review: 'none',
        state: 'closed',
        title: 'Channel icons: regenerate the catalog',
    },
    repo: showcaseRepository,
    title: 'Stopped run: add three channel icons',
};

export const unopenedRepoTask: ShowcaseTask = {
    captain: 'blippy',
    delivery: 'no-repo',
    entries: [
        {
            content: 'Add a dry run flag to the nightly export.',
            kind: 'owner',
            minutesAgo: 32,
        },
        {
            end: {
                error: `Haus could not open ${showcaseRepository}.\nCould not clone ${showcaseRepository} as the Haus GitHub App: The Haus GitHub App needs access to ${showcaseRepository}. Ask an Owner or Admin to install it on zknicker with access to ${showcaseRepository}.`,
                failureKind: 'checkout',
                seconds: 4,
                status: 'failed',
            },
            kind: 'run',
            minutesAgo: 31,
            steps: [],
            summary: 'The Agent turn did not complete.',
        },
    ],
    model: 'gpt-5.6-sol',
    repo: showcaseRepository,
    startedByPerson: true,
    title: 'Repo that will not open: add a dry run flag',
};

const { notes, page } = developmentShowcaseFiles;

export const artifactTask: ShowcaseTask = {
    captain: 'tiny',
    conversationTokens: 46_000,
    entries: [
        {
            end: { seconds: 240, status: 'completed' },
            kind: 'run',
            minutesAgo: 30,
            replies: [
                {
                    at: 180,
                    content: `Wrote up the crop review in [Avatar crop review](haus://workspace/${notes.path}) and mocked the three crops side by side:\n\n\`\`\`page\n${JSON.stringify({ path: page.path, title: page.title })}\n\`\`\``,
                },
                {
                    at: 236,
                    attachment: true,
                    content: 'And here is a sample avatar run through the circle crop.',
                },
            ],
            steps: [
                read(
                    2,
                    'apps/website/src/features/settings/avatar-crop.tsx',
                    'export function AvatarCrop() {'
                ),
                tool(
                    30,
                    2,
                    'write',
                    { content: notes.content, file_path: notes.path },
                    'write avatar-crop-review.md'
                ),
                tool(
                    90,
                    3,
                    'write',
                    { content: page.content, file_path: page.path },
                    'write avatar-crop-states.html'
                ),
                shell(
                    200,
                    30,
                    'bun run scripts/crop-sample.ts --shape circle',
                    'Wrote sample-avatar.png'
                ),
            ],
            summary: 'Reviewed the avatar crops and mocked them.',
        },
        {
            content: 'Circle crop. Ship it.',
            kind: 'owner',
            minutesAgo: 20,
        },
        {
            end: { seconds: 180, status: 'completed' },
            kind: 'run',
            minutesAgo: 19,
            replies: [
                {
                    at: 176,
                    content: `Circle crop is in, approved and green: ${pullUrl(524)}`,
                },
            ],
            steps: [
                edit(
                    10,
                    'apps/website/src/features/settings/avatar-crop.tsx',
                    "shape: 'square'",
                    "shape: 'circle'"
                ),
                shell(40, 30, 'bun test apps/website/src/features/settings', '19 pass\n0 fail'),
                shell(120, 40, 'gh pr create --fill', pullUrl(524)),
            ],
            summary: 'Switched the avatar crop to a circle and opened #524.',
        },
    ],
    model: 'gpt-5.6-terra',
    pullRequest: {
        additions: 38,
        changedFiles: 3,
        checks: 'passing',
        deletions: 12,
        number: 524,
        review: 'approved',
        state: 'open',
        title: 'Avatars: crop uploads to a circle',
    },
    title: 'Artifacts: mock the avatar crop states',
};
