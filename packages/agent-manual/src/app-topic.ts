import type { AppArea, AppPlace, AppPlaceRole } from './app-place-model.ts';
import { appPlaces } from './app-places.ts';
import type { ManualNavigationTopic } from './types.ts';

const areaHeadings: Record<AppArea, string> = {
    you: 'Your account',
    'people-and-agents': 'People and Agents',
    channels: 'Channels',
    projects: 'Projects',
    'agent-setup': "An Agent's setup",
    'connections-and-computers': 'Connections and Computers',
    server: 'This Server',
};

const roleLabels: Record<AppPlaceRole, string | null> = {
    anyone: null,
    attacher: 'the person who attached it',
    'owner-or-admin': 'Owner or Admin',
    owner: 'Server Owner',
};

const commonQuestions = `## Common questions

- What a Computer gives an Agent: each Agent has one Machine, its default Computer, and works with the files and tools that Computer reaches, plus its skills and its Project's connections. A Captain runs tools on another Computer only when the person who attached that Computer made it Shared, and a Task runs only on its own Machine (see topic \`computers\`), and it cannot reach a service it has no connection to. Show this on a folder or file the person names rather than in the abstract.
- What Agents can see: three sources. Agents can read every channel and Task on the Server. People on the Server can see every channel and Captain chat. Among Agents, only the Captain can read its chat. Only the people in a person-to-person DM can read it. Drive lives on the Server too, shared across it, synced into each Captain's \`drive/\` folder, and read by Tasks through the Server. Its Computer's files and tools, plus its Project's connections, are the rest. Name the concrete boundary and never promise perfect secrecy.
- An Agent that does not respond: it may be busy, its Computer may be offline, or its runtime may have failed to start. Ask the person to mention it. Its Captain panel shows the last error, with Restart for an Owner or Admin, and sending it a message also retries. Captain panel → Model shows its Computer's health and model status. Do not blame the person or guess at a local process.
- Product help: Haus App lists no support email, phone number, or response time, so name none. Help with this Server directly.`;

export const appTopic: ManualNavigationTopic = {
    aliases: [
        'privacy',
        'security',
        'what agents can see',
        'agent not responding',
        'iphone app',
        'mobile app',
        'product help',
    ],
    id: 'app',
    kind: 'overview',
    title: 'Where things are in Haus App',
    summary:
        'Find where a setting or control lives in the App, who can use it, and what has no App screen. Also answers common questions: what a Computer gives an Agent, what Agents can see, an Agent that does not respond, the iPhone app, and product help.',
    related: ['index', 'secrets', 'agent', 'reminder', 'trigger'],
    body: `# Where things are in Haus App

When someone asks where to find or change something, give the path below exactly as written. Each step is a label they will see, and a step in parentheses is their own choice, such as which device.

- Name only places this topic lists. If it is not here, say you are not sure where it lives rather than guessing a path.
- Say who can do it. When the asker lacks that role, name who can: an Owner or Admin, the Server Owner, or the person who attached the device.
- These paths are for the desktop and web App. Haus also has an iPhone app on the same Server, laid out differently and without some of these screens; say so rather than giving a path from here. There is no Android app.
- Some things have no App screen. People set a reminder by asking an Agent, so offer to set it yourself with \`haus reminder\`. No App setting turns on avatar generation.

${renderPlaces()}

${commonQuestions}`,
};

export function renderAppPlace(place: AppPlace) {
    const role = roleLabels[place.who];
    const where = `${place.task}: ${place.path.join(' → ')}${role ? ` (${role})` : ''}`;
    const line = where.endsWith('…') ? where : `${where}.`;
    return place.note ? `${line} ${place.note}` : line;
}

function renderPlaces() {
    return (Object.keys(areaHeadings) as AppArea[])
        .map((area) => {
            const lines = appPlaces
                .filter((place) => place.area === area)
                .map((place) => `- ${renderAppPlace(place)}`);
            return `## ${areaHeadings[area]}\n\n${lines.join('\n')}`;
        })
        .join('\n\n');
}
