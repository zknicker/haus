import {
    formatAgentReferenceTarget,
    formatUserReferenceTarget,
    type HausAgentSendResponse,
} from '@haus/api';
import type { z } from 'zod';
import type { AgentCliMessage, agentHistoryResponseSchema } from './agent-api-schemas.ts';
import { renderChannelRow } from './agent-channel-render.ts';
import type { agentServerInfoSchema } from './agent-directory-schemas.ts';
import { formatHistoryLine, formatSender, formatUtcTime } from './agent-format.ts';
import { descriptionSuffix, handleList, timezoneSuffix } from './agent-person-render.ts';
import { renderSentReceipt, type SendReceiptOptions } from './agent-send-receipt.ts';

type AgentSendResponse = HausAgentSendResponse;
type AgentHistoryResponse = z.infer<typeof agentHistoryResponseSchema>;
type AgentServerInfo = z.infer<typeof agentServerInfoSchema>;

export function renderSendResponse(
    target: string,
    response: AgentSendResponse,
    options: SendReceiptOptions = {}
) {
    return response.state === 'sent'
        ? renderSentReceipt(target, response, options)
        : renderHeld(target, response);
}

/** `anchored`: the read used --before, --after, or --around, so the cursor hint is noise. */
export function renderHistory(
    response: AgentHistoryResponse,
    options: { anchored?: boolean } = {}
) {
    const readThrough = response.last_read.after;
    const lines = [
        `## Message History for ${response.target} (${response.messages.length} messages)`,
        ...(readThrough > 0 && !options.anchored
            ? [
                  `Server unread cursor before this read: seq ${readThrough}. Use haus message read --target "${response.target}" --after ${readThrough} to browse newer messages.`,
              ]
            : []),
        '',
        ...response.messages.map(formatHistoryLine),
    ];
    const footer = historyFooter(response);
    if (footer) {
        lines.push('', footer);
    }
    return `${lines.join('\n')}\n`;
}

export function renderSearchResult(source: string, message: AgentCliMessage, query: string) {
    return [
        `<result ref="msg:${message.id}">`,
        `Source: ${source}`,
        `Sender: ${formatSender(message)}`,
        `Time: ${formatUtcTime(message.created_at)}`,
        '<preview>',
        preview(message.content, query),
        '</preview>',
        '</result>',
    ].join('\n');
}

export function renderSearchFooter() {
    return 'Use haus message read --target <target> --around <id> to read surrounding context.';
}

export function renderServerInfo(response: AgentServerInfo, filters: { query?: string } = {}) {
    const lines = [
        '## Server summary',
        `${response.total.channels} channels · ${response.total.projects} projects · ${response.total.agents} agents · ${response.total.humans} humans`,
        'Use --channels, --projects, --agents, --humans, or --query <text> to narrow this view.',
        'Copy a person or Agent link into notes and messages to keep its identity across handle changes.',
    ];
    if (response.channels.length > 0) {
        lines.push('', '## Server Channels', ...response.channels.map(renderChannelRow));
    }
    if (response.projects.length > 0) {
        lines.push('', '## Server Projects', ...response.projects.map(renderProject));
    }
    if (response.agents.length > 0) {
        lines.push(
            '',
            '## Server Agents',
            ...response.agents.map((agent) => renderPerson(agent, 'agent'))
        );
    }
    if (response.humans.length > 0) {
        lines.push(
            '',
            '## Server Humans',
            ...response.humans.map((human) => renderPerson(human, 'user'))
        );
    }
    const nextCommands = serverInfoNextCommands(response, filters);
    if (nextCommands.length > 0) {
        lines.push('', ...nextCommands);
    }
    return `${lines.join('\n')}\n`;
}

function renderHeld(target: string, response: Extract<AgentSendResponse, { state: 'held' }>) {
    const shown = response.shownMessages.length;
    const lines = [
        `Freshness hold: showing latest ${shown} of ${response.newMessageCount} newer messages.`,
    ];
    if (response.omittedMessageCount > 0) {
        lines.push(
            `${response.omittedMessageCount} earlier newer messages were omitted. Use haus message read --target "${target}" to review them.`
        );
    }
    lines.push('Your message was not sent; it is saved as a draft. Review this context.');
    if (response.formalMentionCount > 0) {
        lines.push(
            `You were formally mentioned in ${response.formalMentionCount} of these newer messages.`
        );
    }
    lines.push('', ...response.shownMessages.map(formatHistoryLine), '', 'Choose one path:');
    lines.push(
        '- If what you just read already says what you meant to say (for example, someone already answered), or makes your message unnecessary, send nothing.',
        `- Revise: send a new plain message to ${target}; it replaces the saved draft.`,
        `- Send unchanged: haus message send --send-draft --target "${target}"`
    );
    if (response.continueAnywaySuggested) {
        lines.push(
            `- After repeated holds, send unchanged anyway: haus message send --send-draft --anyway --target "${target}"`
        );
    }
    return `${lines.join('\n')}\n`;
}

function historyFooter(response: AgentHistoryResponse) {
    if (!response.has_more) {
        return null;
    }
    const minimum = response.messages[0]?.sequence;
    const maximum = response.messages.at(-1)?.sequence;
    const teachings = [
        ...(response.has_older && minimum !== undefined
            ? [`Use --before ${minimum} to see older messages.`]
            : []),
        ...(response.has_newer && maximum !== undefined
            ? [`Use --after ${maximum} to see newer messages.`]
            : []),
    ];
    return `--- ${response.messages.length} messages shown. ${teachings.join(' ')} ---`;
}

function preview(content: string, query: string) {
    const matchAt = content.toLocaleLowerCase().indexOf(query.toLocaleLowerCase());
    if (matchAt < 0 || query.length === 0) {
        const end = Math.min(content.length, 200);
        return `${escapeXml(content.slice(0, end))}${end < content.length ? '<omit />' : ''}`;
    }
    const start = Math.max(0, matchAt - 80);
    const end = Math.min(content.length, matchAt + query.length + 120);
    return [
        start > 0 ? '<omit />' : '',
        escapeXml(content.slice(start, matchAt)),
        `<match>${escapeXml(content.slice(matchAt, matchAt + query.length))}</match>`,
        escapeXml(content.slice(matchAt + query.length, end)),
        end < content.length ? '<omit />' : '',
    ].join('');
}

function renderProject(project: AgentServerInfo['projects'][number]) {
    const marks = [
        project.key,
        ...(project.home ? ['yours'] : []),
        ...(project.archived ? ['archived'] : []),
    ];
    return `${project.name} [${marks.join(', ')}] Captains: ${handleList(project.captains)}${descriptionSuffix(project.description)}`;
}

function renderPerson(
    person: { description: string | null; handle: string; id: string; timezone?: string | null },
    kind: 'agent' | 'user'
) {
    if (kind === 'agent') {
        return `[@${person.handle}](${formatAgentReferenceTarget(person.id)})${descriptionSuffix(person.description)}`;
    }
    return `[@${person.handle}](${formatUserReferenceTarget(person.id)})${timezoneSuffix(person.timezone)}${descriptionSuffix(person.description)}`;
}

function serverInfoNextCommands(response: AgentServerInfo, filters: { query?: string }) {
    const sectionFlags = [
        ['channels', '--channels'],
        ['projects', '--projects'],
        ['agents', '--agents'],
        ['humans', '--humans'],
    ] as const;
    return sectionFlags.flatMap(([section, flag]) => {
        if (!response.hasMore[section]) {
            return [];
        }
        const command = [
            'haus server info',
            flag,
            ...(filters.query ? ['--query', quoteCommandValue(filters.query)] : []),
            `--offset ${response.offset + response.limit}`,
            `--limit ${response.limit}`,
        ];
        return [`Next: ${command.join(' ')}`];
    });
}

function quoteCommandValue(value: string) {
    return `'${value.replaceAll("'", `'"'"'`)}'`;
}

function escapeXml(value: string) {
    return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}
