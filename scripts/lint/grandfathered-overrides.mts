import type { OxlintConfig } from 'oxlint';
import grandfathered from './grandfathered.json' with { type: 'json' };

export interface Grandfathered {
    allowances: Record<string, Record<string, number>>;
    complexity: Record<string, number>;
}

const list: Grandfathered = grandfathered;
const disabled = process.env.HAUS_LINT_GRANDFATHER === 'off';

export function grandfatherOverrides(config: OxlintConfig) {
    if (disabled) {
        return [];
    }
    const configured = configuredRules(config);
    const ceilings = new Map<number, string[]>();
    for (const [file, ceiling] of Object.entries(list.complexity)) {
        ceilings.set(ceiling, [...(ceilings.get(ceiling) ?? []), file]);
    }
    return [
        ...Object.entries(list.allowances).map(([rule, counts]) => ({
            files: Object.keys(counts),
            rules: { [rule]: warn(configured.get(rule)) },
        })),
        ...[...ceilings].map(([ceiling, files]) => ({
            files,
            rules: { complexity: ['error', ceiling] as ['error', number] },
        })),
    ];
}

function configuredRules(config: OxlintConfig) {
    const scopes = [
        config.rules ?? {},
        ...(config.overrides ?? []).map(({ rules }) => rules ?? {}),
    ];
    return new Map(scopes.flatMap((rules) => Object.entries(rules)));
}

function warn(setting: unknown) {
    return Array.isArray(setting) ? ['warn', ...setting.slice(1)] : 'warn';
}
