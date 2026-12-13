const monthNames = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
] as const;

export function count(value: number) {
    return value.toLocaleString('en-US');
}

export function plural(value: number, one: string, many = `${one}s`) {
    return value === 1 ? one : many;
}

export function tokens(value: number) {
    if (value >= 1_000_000_000) {
        return `${trimmed(value / 1_000_000_000)} billion`;
    }
    if (value >= 1_000_000) {
        return `${trimmed(value / 1_000_000)} million`;
    }
    if (value >= 10_000) {
        return `${trimmed(value / 1000)} thousand`;
    }
    return count(value);
}

export function compactTokens(value: number) {
    return new Intl.NumberFormat('en-US', {
        maximumFractionDigits: 1,
        notation: 'compact',
    }).format(value);
}

export function hour(value: number) {
    if (value === 0) {
        return 'midnight';
    }
    if (value === 12) {
        return 'noon';
    }
    return value < 12 ? `${value}am` : `${value - 12}pm`;
}

export function clock(minuteOfDay: number) {
    const hours = Math.floor(minuteOfDay / 60);
    const minutes = String(minuteOfDay % 60).padStart(2, '0');
    const suffix = hours < 12 ? 'am' : 'pm';
    const displayHour = hours % 12 === 0 ? 12 : hours % 12;
    return `${displayHour}:${minutes}${suffix}`;
}

export function monthDay(date: string) {
    const [, month, day] = date.split('-').map(Number);
    return `${monthName(month ?? 0)} ${day}`;
}

export function monthName(month: number) {
    const name = monthNames[month - 1];
    if (!name) {
        throw new Error(`No month ${month}.`);
    }
    return name;
}

export function duration(seconds: number) {
    if (seconds < 60) {
        return `${seconds} ${plural(seconds, 'second')}`;
    }
    const minutes = Math.round(seconds / 60);
    if (minutes < 60) {
        return `${minutes} ${plural(minutes, 'minute')}`;
    }
    const hours = Math.round(minutes / 60);
    return `${hours} ${plural(hours, 'hour')}`;
}

function trimmed(value: number) {
    return value.toFixed(1).replace(/\.0$/, '');
}
