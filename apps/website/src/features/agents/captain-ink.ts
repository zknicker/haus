const rgbHex = /^#[\da-f]{6}$/iu;

export function captainInk(hex: string) {
    if (!rgbHex.test(hex)) {
        return hex;
    }
    const rgb = [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16));
    return `light-dark(${adjust(rgb, false)}, ${adjust(rgb, true)})`;
}

function adjust(rgb: number[], dark: boolean) {
    const endpoint = dark ? 255 : 0;
    const readable = (channels: number[]) => {
        const luminance = channels.reduce((sum, byte, index) => {
            const value = byte / 255;
            const linear = value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
            return sum + linear * ([0.2126, 0.7152, 0.0722][index] ?? 0);
        }, 0);
        return dark ? luminance >= 0.41 : luminance <= 0.13;
    };
    let low = 0;
    let high = 256;
    while (low < high) {
        const step = Math.floor((low + high) / 2);
        if (readable(blend(step))) {
            high = step;
        } else {
            low = step + 1;
        }
    }
    return `#${blend(high)
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('')}`;

    function blend(step: number) {
        return rgb.map((byte) => Math.round(byte + ((endpoint - byte) * step) / 256));
    }
}
