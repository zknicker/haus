import { humanTimezoneSchema } from '@haus/api/membership';

export function deviceTimezone(
    zone: string | undefined = Intl.DateTimeFormat().resolvedOptions().timeZone
): string | undefined {
    const parsed = humanTimezoneSchema.safeParse(zone);
    return parsed.success ? parsed.data : undefined;
}

export interface TimezoneOption {
    id: string;
    label: string;
}

export function timezoneOptions(current: string | null): TimezoneOption[] {
    const zones = new Set(Intl.supportedValuesOf('timeZone'));
    zones.add('UTC');
    if (current) {
        zones.add(current);
    }
    return [...zones]
        .sort((left, right) => left.localeCompare(right))
        .map((id) => ({ id, label: id.replaceAll('_', ' ') }));
}

export function matchesTimezoneSearch(label: string, input: string): boolean {
    const normalize = (value: string) => value.replaceAll('_', ' ').trim().toLowerCase();
    return normalize(label).includes(normalize(input));
}
