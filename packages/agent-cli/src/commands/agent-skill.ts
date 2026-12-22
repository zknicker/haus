import { type AgentApiRequester, createAgentApiClient } from '../agent-api-client.ts';
import {
    agentSkillListResponseSchema,
    agentSkillViewResponseSchema,
} from '../agent-api-schemas.ts';
import { AgentCliError } from '../agent-error.ts';
import type { ParsedArgs } from '../parse.ts';
import type { SubCommand } from '../subcommand.ts';

interface SkillDeps {
    client: AgentApiRequester;
    write(text: string): void;
}

export const SKILL_SUBCOMMANDS: SubCommand[] = [
    {
        examples: ['haus skill list'],
        flags: [],
        name: 'list',
        positionals: [],
        run: () => runSkillList(defaultDeps()),
        summary: 'List skills in your Agent library',
        usage: 'haus skill list',
    },
    {
        examples: ['haus skill view release-checks'],
        flags: [],
        name: 'view',
        positionals: ['<skillId>'],
        run: (args) => runSkillView(args, defaultDeps()),
        summary: 'Read a skill and name its support files',
        usage: 'haus skill view <skillId>',
    },
];

export async function runSkillList(deps: SkillDeps) {
    const response = await deps.client.request('/api/agent/skills', agentSkillListResponseSchema);
    const lines = response.skills.map((skill) => `${skill.id} — ${skill.description}`);
    deps.write(`${lines.length > 0 ? lines.join('\n') : 'No skills found.'}\n`);
    deps.write(
        'Read one with haus skill view <skillId>. Each is a folder you edit at drive/agents/<your handle>/skills/<skillId>/.\n'
    );
    return 0;
}

export async function runSkillView(args: ParsedArgs, deps: SkillDeps) {
    const skillId = requireSkillId(args);
    const response = await deps.client.request(
        `/api/agent/skills/${encodeURIComponent(skillId)}`,
        agentSkillViewResponseSchema
    );
    deps.write(response.content.endsWith('\n') ? response.content : `${response.content}\n`);
    deps.write(`\nFolder: drive/agents/<your handle>/skills/${skillId}/\n`);
    if (response.supportFiles.length > 0) {
        deps.write('Support files in it:\n');
        for (const file of response.supportFiles) {
            deps.write(`- ${file.path}\n`);
        }
    }
    return 0;
}

function requireSkillId(args: ParsedArgs) {
    const skillId = args.positionals[0];
    if (!skillId) {
        throw new AgentCliError('INVALID_ARG', 'A skill id is required.');
    }
    return skillId;
}

function defaultDeps() {
    return {
        client: createAgentApiClient(),
        write: (text) => process.stdout.write(text),
    } satisfies SkillDeps;
}
