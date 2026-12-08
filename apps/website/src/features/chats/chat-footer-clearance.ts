export function chatFooterClearance(input: {
    footerBottom: number;
    footerTop: number;
    stackTop?: number | undefined;
}): number {
    const top =
        input.stackTop === undefined ? input.footerTop : Math.min(input.footerTop, input.stackTop);

    return Math.max(0, Math.ceil(input.footerBottom - top));
}
