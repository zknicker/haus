/** Stands where Haus took the middle out of a tool result that the model's harness would not have carried whole. */
export function formatToolResultCut(bytesLeftOut: number, mostBytes: number) {
    const [left, most] = [bytesLeftOut, mostBytes].map((bytes) => bytes.toLocaleString('en-US'));
    return `[${left} bytes left out here. A tool result reaches you with at most ${most} bytes, so ask for a narrower part to read the rest.]`;
}
