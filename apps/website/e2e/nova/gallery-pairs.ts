const product = [
    [
        'sidebar',
        'Sidebar',
        'Search and New',
        'Compare the Search pill, shortcut, gap, and circular New button. The sidebar width is adjustable.',
    ],
    [
        'home',
        'Home composer',
        'Repository picker',
        'Hover No repo. Compare the icon insets, label baseline and gap to the chevron.',
    ],
    [
        'device',
        'Home composer',
        'Device picker',
        'Hover Development Mac. Check both sides of the laptop icon.',
    ],
    [
        'home-menu',
        'Home composer',
        'Repository picker open',
        'Compare the bottom-start anchor, matching repository options and selected No repo row.',
    ],
    [
        'device-selected',
        'Home composer',
        'Device selection and focus',
        'Compare Cloud and the focused trigger. Electron uses the keyboard. Gallery dispatches the native menu action.',
    ],
    [
        'model',
        'Home composer',
        'Model picker',
        'Inspect provider headings, disconnected Opus, the current choice and the anchored effort slider.',
    ],
    [
        'model-empty',
        'Home composer',
        'No model matches',
        'Type absent. The empty result keeps the search field, panel and effort control in place.',
    ],
    [
        'message',
        'AI chat',
        'Message click',
        'A click must leave selectable text without a field outline. Check the hover actions and the avatar.',
    ],
    [
        'context',
        'AI chat',
        'Secondary click',
        'Compare the six quick reactions, then Copy, Reply and View turn details.',
    ],
    [
        'reactions',
        'AI chat',
        'Add reaction',
        'Check the end alignment, gap and emoji order. The grid flips above the button if space below is tight. Escape returns to the menu.',
    ],
    ['stamp-65', 'AI chat', 'Stamp at 65 ms', 'Compare the tilted silhouette on entry.'],
    ['stamp-338', 'AI chat', 'Landing at 338 ms', 'Check the squash, impact ring and puffs.'],
    [
        'stamp-455',
        'AI chat',
        'Rebound at 455 ms',
        'Check the vertical stretch and scattering specks.',
    ],
    [
        'stamp-1250',
        'AI chat',
        'Settled sticker',
        'Check the 20 pt emoji, outline, shadow and tilt.',
    ],
    ['stamp-light', 'AI chat', 'Light sticker', 'Compare the white die-cut and the soft shadow.'],
    [
        'decision',
        'Decisions',
        'Decision in chat',
        'Check the question, evidence, recommended answer and custom reply.',
    ],
    [
        'answer',
        'Decisions',
        'Writing a reply',
        'Check the compact composer, empty send state and Cancel.',
    ],
    [
        'inbox',
        'Inbox',
        'Decision in Inbox',
        'Compare the Captain header, Open chat action and numbered choices.',
    ],
    [
        'tabs',
        'Workspace tabs',
        'Active workspace tab',
        'Check the embedded portrait, close target and adjacent plus.',
    ],
    ['task', 'Task chat', 'Task activity', 'Inspect the collapsed header and trailing chevron.'],
    [
        'expanded',
        'Task chat',
        'Expanded activity',
        'Compare the three steps, metadata and nested disclosures.',
    ],
    [
        'color',
        'Color picker',
        'Accent color',
        'Check the swatch anchor, spectrum, hue and hex field. Escape returns to the swatch.',
    ],
    [
        'command-search',
        'Search & commands',
        'Command menu filtered',
        'Drive highlights before Return. Down keeps the editor focused. Escape clears the query in both apps. A second Escape closes the Haus dialog or releases focus in the embedded Gallery card. Compare the highlight, clear button and footer.',
    ],
    [
        'chat-search',
        'Chat search',
        'Chat search with no results',
        'Typed novanotfound. Compare the field, clear button and focus outline. The crops exclude the results and sender filter.',
    ],
    [
        'chat-search-cleared',
        'Chat search',
        'Chat search cleared',
        'Clear search empties the field and keeps focus. The Haus placeholder is Search messages... and the Gallery label is Search messages.',
    ],
    [
        'project-filter',
        'Search & commands',
        'Project filter with no matches',
        'Typed absent in New issue Project. Only New project remains in the popover anchored to the Project trigger. The first Escape clears the query and keeps the search focused. A second Escape closes the popover, keeps the Project and returns focus to the trigger.',
    ],
    [
        'code',
        'Text fields',
        'Device login',
        'Compare the eight slots, separator and four typed characters on the login page.',
    ],
] as const;

const fixtures = [
    ['button', 'Buttons', 'Primary', 'Compare the intrinsic label width, padding and radius.'],
    ['hover', 'Buttons', 'Pointer hover', 'Compare the hover color at rest.'],
    [
        'press',
        'Buttons',
        'Pointer held',
        'Compare the pressed color and settled scale before release.',
    ],
    [
        'focus',
        'Buttons',
        'Tab focus',
        'Check ring color, gap and radius before activating with Space.',
    ],
    [
        'disabled',
        'Buttons',
        'Disabled',
        'Compare grouped opacity. Tab skips this button in both clients.',
    ],
    ['switch', 'Selection', 'Switch on', 'Check the track and thumb with keyboard focus.'],
    [
        'off',
        'Selection',
        'Switch off',
        'Turn off with Space, move focus away and inspect the resting thumb.',
    ],
    [
        'device-hover',
        'Icon buttons',
        'Device link hover',
        'Compare HeroUI Pro ItemCard with PressableFeedback.Highlight.',
    ],
    [
        'device-press',
        'Icon buttons',
        'Device link held',
        'Compare feedback while the link is held down.',
    ],
    [
        'usage-focus',
        'Usage & charts',
        'Usage range focus',
        'Press Left from 30 days. Focus moves to 7 days while 30 days stays selected. A second Left stays on 7 days.',
    ],
    [
        'usage-segment',
        'Usage & charts',
        'Usage range segment',
        'Press Space on the focused 7 days to commit it. Compare the selected pill, dividers and focus.',
    ],
    [
        'opacity-slider',
        'Sliders & steppers',
        'Image opacity cell slider',
        'Press Home, then Right Arrow. Compare the one percent fill, thumb and output.',
    ],
] as const;

export const pairs = [...product, ...fixtures] as const;

export function isFixture(key: string) {
    return fixtures.some(([id]) => id === key);
}
