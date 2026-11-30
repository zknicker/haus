import {
    type AppPlace,
    computers,
    computersGroup,
    label,
    secrets,
    secretsRow,
    settingsEntry,
    settingsSection,
} from './app-place-model.ts';

const computerRepos = 'features/computers/computer-repos-section.tsx';
const githubAddOrganization = 'features/settings/github/github-add-organization.tsx';
const githubOrgSection = 'features/settings/github/github-org-section.tsx';

export const computerAppPlaces: readonly AppPlace[] = [
    {
        area: 'connections-and-computers',
        task: 'Connect an MCP server',
        path: ['Settings', 'Connections'],
        who: 'owner-or-admin',
        anchors: [settingsEntry(), settingsSection('connections')],
    },
    {
        area: 'connections-and-computers',
        task: 'Connect GitHub and install the Haus GitHub App on a GitHub organization or account',
        path: ['Settings', 'GitHub', 'Add organization'],
        who: 'owner-or-admin',
        anchors: [
            settingsEntry(),
            settingsSection('github'),
            label(githubAddOrganization, 'Add organization'),
        ],
    },
    {
        area: 'connections-and-computers',
        task: 'Add a Computer',
        path: ['Settings', 'Devices', 'Add device'],
        who: 'owner-or-admin',
        note: 'It is the Add device button on Devices.',
        anchors: [settingsEntry(), computers(), label(computersGroup, 'Add device')],
    },
    {
        area: 'connections-and-computers',
        task: 'Connect a 1Password vault to a Computer',
        path: ['Settings', 'Devices', '(your device)', 'Tools', '1Password', 'Connect'],
        who: 'owner',
        note: 'Desktop App only.',
        anchors: [
            settingsEntry(),
            computers(),
            secrets(),
            label(secretsRow, '1Password'),
            label(secretsRow, 'Connect'),
        ],
    },
    {
        area: 'connections-and-computers',
        task: 'Pick up items newly added to that vault',
        path: ['Settings', 'Devices', '(your device)', 'Tools', 'Refresh items'],
        who: 'owner',
        note: 'Desktop App only.',
        anchors: [settingsEntry(), computers(), secrets(), label(secretsRow, 'Refresh items')],
    },
    {
        area: 'connections-and-computers',
        task: 'Let every Captain on the Server run tools on a device',
        path: ['Settings', 'Devices', '(your device)', 'Access', 'Shared'],
        who: 'attacher',
        note: 'Off, the default, only Captains and Tasks whose Machine it is run tools there. An Owner or Admin can turn it off.',
        anchors: [
            settingsEntry(),
            computers(),
            label('features/computers/computer-access-section.tsx', 'Access'),
            label('features/computers/device-access-rows.tsx', 'Shared'),
        ],
    },
    {
        area: 'connections-and-computers',
        task: 'Turn on computer use for a Mac',
        path: ['Settings', 'Devices', '(your device)', 'Access', 'Computer use'],
        who: 'attacher',
        note: 'It covers every agent that runs tools there. An Owner or Admin can turn it off.',
        anchors: [
            settingsEntry(),
            computers(),
            label('features/computers/computer-access-section.tsx', 'Access'),
            label('features/computers/device-access-rows.tsx', 'Computer use'),
        ],
    },
    {
        area: 'connections-and-computers',
        task: "See the Server's repos, grouped by GitHub organization or account",
        path: ['Settings', 'GitHub'],
        who: 'anyone',
        note: 'A repo the Haus GitHub App cannot reach shows No access.',
        anchors: [settingsEntry(), settingsSection('github')],
    },
    {
        area: 'connections-and-computers',
        task: "Add a repo to the Server's list by name",
        path: ['Settings', 'GitHub', '(the organization)', 'Add repository'],
        who: 'owner-or-admin',
        anchors: [
            settingsEntry(),
            settingsSection('github'),
            label(githubOrgSection, 'Add repository'),
        ],
    },
    {
        area: 'connections-and-computers',
        task: 'Grant the Haus GitHub App access to more repos, or unlink an organization',
        path: ['Settings', 'GitHub', '(the organization)', '•••', 'Manage access on GitHub'],
        who: 'owner-or-admin',
        note: 'Unlink is in the same menu.',
        anchors: [
            settingsEntry(),
            settingsSection('github'),
            label(githubOrgSection, 'Manage access on GitHub'),
            label(githubOrgSection, 'Unlink'),
        ],
    },
    {
        area: 'connections-and-computers',
        task: 'Choose where Haus clones repos on a device',
        path: ['Settings', 'Devices', '(your device)', 'Repositories', 'Repos folder'],
        who: 'attacher',
        note: 'A change applies to new clones; existing clones stay where they are.',
        anchors: [
            settingsEntry(),
            computers(),
            label(computerRepos, 'Repositories'),
            label('features/computers/repos-folder-row.tsx', 'Repos folder'),
        ],
    },
    {
        area: 'connections-and-computers',
        task: 'Link checkouts already on a device, or unlink one',
        path: ['Settings', 'Devices', '(your device)', 'Repositories', 'Link checkouts'],
        who: 'attacher',
        note: "Each repo's ••• menu changes a linked folder, unlinks it, or removes a Haus clone.",
        anchors: [
            settingsEntry(),
            computers(),
            label(computerRepos, 'Repositories'),
            label(computerRepos, 'Link checkouts'),
        ],
    },
    {
        area: 'connections-and-computers',
        task: "Connect a Captain's model account (Claude, ChatGPT, SuperGrok or an API key)",
        path: ['Settings', 'Models', 'Add connection'],
        who: 'owner',
        anchors: [
            settingsEntry(),
            settingsSection('models'),
            label(
                'features/settings/models/connections/model-connections-group.tsx',
                'Add connection'
            ),
        ],
    },
    {
        area: 'connections-and-computers',
        task: 'Add an image generation provider key',
        path: ['Settings', 'Models', 'Image generation'],
        who: 'owner',
        anchors: [
            settingsEntry(),
            settingsSection('models'),
            label(
                'features/settings/image-generation/image-generation-group.tsx',
                'Image generation'
            ),
        ],
    },
];
