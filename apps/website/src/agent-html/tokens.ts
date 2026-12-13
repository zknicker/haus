export const agentHtmlTokenNames = [
    '--font-sans',
    '--font-mono',
    '--app-ui-font-size',
    '--background',
    '--surface',
    '--surface-secondary',
    '--surface-tertiary',
    '--foreground',
    '--muted-foreground',
    '--foreground-tertiary',
    '--border',
    '--border-strong',
    '--accent',
    '--accent-foreground',
    '--accent-bg',
    '--success',
    '--success-foreground',
    '--success-bg',
    '--warning',
    '--warning-foreground',
    '--warning-bg',
    '--error',
    '--error-foreground',
    '--error-bg',
    '--chart-1',
    '--chart-2',
    '--chart-3',
    '--chart-4',
    '--chart-5',
    '--radius',
    '--radius-card',
    '--pad-sm',
    '--pad-md',
    '--pad-lg',
    '--gap-xs',
    '--gap-sm',
    '--gap-md',
    '--gap-lg',
] as const;

const hostRoleOverrides: Record<string, string> = {
    '--accent-foreground': '--accent-soft-foreground',
    '--radius': '--radius-control',
    '--success-foreground': '--success-soft-foreground',
    '--warning-foreground': '--warning-soft-foreground',
};

function hostRoleFor(name: string) {
    return hostRoleOverrides[name] ?? name;
}

export function agentHtmlColorScheme() {
    if (typeof document === 'undefined') {
        return 'dark' satisfies 'dark' | 'light';
    }

    return (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark') satisfies
        | 'dark'
        | 'light';
}

export function agentHtmlTokenDeclarations() {
    if (typeof document === 'undefined' || typeof window.getComputedStyle !== 'function') {
        return '';
    }

    const computed = window.getComputedStyle(document.documentElement);
    const read = (name: string) => computed.getPropertyValue(name).trim();

    return [
        ...agentHtmlTokenNames
            .map((name) => ({ name, value: read(hostRoleFor(name)) }))
            .filter((token) => token.value.length > 0)
            .map((token) => `${token.name}: ${token.value};`),
        '--chart-grid: color-mix(in srgb, var(--border-strong) 58%, transparent);',
        '--chart-label: color-mix(in srgb, var(--muted-foreground) 86%, transparent);',
    ].join('\n');
}

export function agentHtmlTokenCss(scheme: 'dark' | 'light') {
    const declarations = agentHtmlTokenDeclarations();

    if (declarations.length === 0) {
        return '';
    }

    return `:root{color-scheme:${scheme};${declarations.split('\n').join('')}}`;
}

export function injectHostTokenStyle(html: string, tokenCss: string) {
    if (tokenCss.length === 0) {
        return html;
    }

    const styleTag = `<style data-haus-tokens>${tokenCss}</style>`;
    const headMatch = /<head[^>]*>/iu.exec(html);

    if (headMatch) {
        const insertAt = headMatch.index + headMatch[0].length;
        return `${html.slice(0, insertAt)}${styleTag}${html.slice(insertAt)}`;
    }

    return `${styleTag}${html}`;
}
