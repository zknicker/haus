const headerCharacters = 65_536;
const startsOfFrame = new Set([0xc0, 0xc1, 0xc2]);

export function jpegPixels(base64: string) {
    const bytes = Buffer.from(base64.slice(0, headerCharacters), 'base64');
    for (let at = 2; at + 9 <= bytes.length; at += 2 + bytes.readUInt16BE(at + 2)) {
        if (startsOfFrame.has(bytes.readUInt8(at + 1))) {
            return { height: bytes.readUInt16BE(at + 5), width: bytes.readUInt16BE(at + 7) };
        }
    }
    return { height: 0, width: 0 };
}
