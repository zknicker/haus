import { homedir } from 'node:os';

const thisMacLoginId = 'this-mac';
const devSwitch = 'HAUS_DEV_ANTIGRAVITY_THIS_MAC';

export function usesThisMac(loginId: string) {
    return loginId === thisMacLoginId && process.env[devSwitch] === '1';
}

export function antigravityThisMac() {
    return { AGY_CLI_DISABLE_AUTO_UPDATE: 'true', HOME: homedir() };
}
