import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { columnById, readColumns, readSkills } from './columns.mjs';
import { visualsBattery } from './engine/prompts.mjs';
import {
    agentHtmlSandbox,
    buildVisualDocument,
    tokensCssFor,
    visualHeights,
    visualSizeMessageType,
} from './engine/render.mjs';
import { readSkillFragments, skillDir, skillModules } from './engine/skill-fragments.mjs';
import { enqueue, fragmentCheck, recentJobs, startFragmentCheck } from './jobs.mjs';
import { efforts, models } from './models.mjs';
import { replyToHtml } from './reply-html.mjs';
import { readResults, resultsDir } from './run-reader.mjs';

const lab = path.dirname(fileURLToPath(import.meta.url));
const schemes = ['light', 'dark'];
const port = Number(process.env.PORT ?? 4390);

const readState = async () => {
    const skills = readSkills();
    const columns = readColumns();
    return {
        columns: columns.map(({ id, modelId, skill }) => ({ id, model: modelId, skill })),
        efforts,
        fragmentCheck,
        frame: {
            heights: visualHeights,
            sandbox: agentHtmlSandbox,
            sizeMessageType: visualSizeMessageType,
        },
        jobs: recentJobs(),
        models: models.map(({ id, label, reasoning }) => ({ id, label, reasoning })),
        modules: skillModules.map(withoutExtension),
        prompts: visualsBattery.map((item) => ({ ask: item.ask, slug: item.slug })),
        results: await readResults(columns),
        skills: skills.map(({ id, label, source }) => ({ id, label, source })),
    };
};

const moduleIndex = () => {
    const index = new Map();
    for (const module of skillModules) {
        const text = readFileSync(path.join(skillDir, module), 'utf8');
        for (const match of text.matchAll(/fragments\/([a-z0-9-]+)\.md/gu)) {
            if (!index.has(match[1])) {
                index.set(match[1], module);
            }
        }
    }
    return index;
};

const json = (body, status = 200) =>
    new Response(JSON.stringify(body), {
        headers: { 'cache-control': 'no-store', 'content-type': 'application/json' },
        status,
    });

const html = (body) =>
    new Response(body, {
        headers: { 'cache-control': 'no-store', 'content-type': 'text/html; charset=utf-8' },
    });

const insideResults = (rel) => {
    if (path.isAbsolute(rel) || rel.split(/[\\/]/u).includes('..')) {
        return null;
    }
    const target = path.join(resultsDir, rel);
    return target.startsWith(`${resultsDir}${path.sep}`) ? target : null;
};

const renderReply = async (request) => {
    const rel = new URL(request.url).searchParams.get('path') ?? '';
    if (!rel.endsWith('.reply.md')) {
        return new Response('path must be a .reply.md under results/', { status: 400 });
    }
    const target = insideResults(rel);
    if (!target) {
        return new Response('path must be relative to results/ and may not traverse', {
            status: 400,
        });
    }
    const markdown = await readFile(target, 'utf8').catch(() => null);
    return markdown === null
        ? new Response(`no reply at results/${rel}`, { status: 404 })
        : html(replyToHtml(markdown));
};

const renderVisual = async (request) => {
    const params = new URL(request.url).searchParams;
    const scheme = params.get('scheme') ?? 'dark';
    const rel = params.get('path') ?? '';
    if (!schemes.includes(scheme)) {
        return json({ error: 'unknown scheme' }, 400);
    }
    if (!rel.endsWith('.visual.html')) {
        return json({ error: 'not a visual' }, 400);
    }
    const target = insideResults(rel);
    if (!target) {
        return json({ error: 'outside results' }, 403);
    }
    const source = await readFile(target, 'utf8').catch(() => null);
    return source === null
        ? new Response('not found', { status: 404 })
        : html(buildVisualDocument({ html: source, scheme }));
};

const renderFragment = (request) => {
    const params = new URL(request.url).searchParams;
    const scheme = params.get('scheme') ?? 'dark';
    if (!schemes.includes(scheme)) {
        return json({ error: 'unknown scheme' }, 400);
    }
    const fragment = readSkillFragments().find(
        (candidate) => candidate.slug === params.get('slug')
    );
    return fragment
        ? html(buildVisualDocument({ html: fragment.html, scheme }))
        : json({ error: 'unknown fragment' }, 404);
};

const serveResult = async (pathname) => {
    const target = insideResults(decodeURIComponent(pathname.slice('/results/'.length)));
    if (!target) {
        return new Response('nope', { status: 403 });
    }
    const file = Bun.file(target);
    return (await file.exists())
        ? new Response(file, { headers: { 'cache-control': 'no-store' } })
        : new Response('not found', { status: 404 });
};

const effortFor = (spec, requested) => (efforts.includes(requested) ? requested : spec.reasoning);

Bun.serve({
    idleTimeout: 60,
    port,
    routes: {
        '/': () => new Response(Bun.file(path.join(lab, 'index.html'))),
        '/api/fragment': renderFragment,
        '/api/fragments': () => {
            const owners = moduleIndex();
            return json({
                modules: skillModules,
                fragments: readSkillFragments().map((fragment) => ({
                    kind: fragment.kind,
                    module: owners.get(fragment.slug) ?? 'unreferenced',
                    name: fragment.name,
                    slug: fragment.slug,
                })),
            });
        },
        '/api/fragments/check': {
            POST: () => {
                startFragmentCheck();
                return json({ fragmentCheck });
            },
        },
        '/api/reply': renderReply,
        '/api/run': {
            POST: async (request) => {
                const body = await request.json();
                const column = columnById(body.column);
                if (!column) {
                    return json({ error: 'unknown column' }, 400);
                }
                return json({ job: enqueue(column, body.only, effortFor(column, body.effort)) });
            },
        },
        '/api/run-all': {
            POST: async (request) => {
                const body = await request.json().catch(() => ({}));
                if (!(Array.isArray(body.columns) && body.columns.length > 0)) {
                    return json({ error: 'name the columns to run' }, 400);
                }
                const columns = readColumns();
                const picked = body.columns.map((id) => columnById(id, columns));
                if (!picked.every(Boolean)) {
                    return json({ error: 'unknown column' }, 400);
                }
                return json({
                    jobs: picked.map((column) =>
                        enqueue(
                            column,
                            body.only,
                            effortFor(column, body.efforts?.[column.modelId])
                        )
                    ),
                });
            },
        },
        '/api/state': async () => json(await readState()),
        '/api/tokens': (request) => {
            const scheme = new URL(request.url).searchParams.get('scheme') ?? 'dark';
            return schemes.includes(scheme)
                ? new Response(tokensCssFor(scheme), {
                      headers: {
                          'cache-control': 'no-store',
                          'content-type': 'text/css; charset=utf-8',
                      },
                  })
                : json({ error: 'unknown scheme' }, 400);
        },
        '/api/visual': renderVisual,
        '/results/*': (request) => serveResult(new URL(request.url).pathname),
    },
});

process.stdout.write(`visuals lab: http://localhost:${port}\n`);
process.stdout.write('runs are real model turns on your own logins and cost money\n');

function withoutExtension(name) {
    return name.replace(/\.md$/u, '');
}
