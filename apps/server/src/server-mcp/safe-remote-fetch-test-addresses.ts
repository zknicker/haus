export const { reachableAddress, refusingAddress } = loopbackPair();

function loopbackPair() {
    // WARNING: macOS configures only 127.0.0.1 on lo0, so a connect to 127.0.0.2 hangs instead of being refused.
    if (canBind('127.0.0.2')) {
        return { reachableAddress: '127.0.0.1', refusingAddress: '127.0.0.2' };
    }
    return { reachableAddress: '::1', refusingAddress: '127.0.0.1' };
}

function canBind(hostname: string) {
    try {
        Bun.listen({ hostname, port: 0, socket: { data() {} } }).stop(true);
        return true;
    } catch {
        return false;
    }
}
