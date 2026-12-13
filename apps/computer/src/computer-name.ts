import { hostname, platform } from 'node:os';

const maximumComputerNameLength = 100;

export async function readComputerName() {
    if (platform() === 'darwin') {
        try {
            const child = Bun.spawn(['scutil', '--get', 'ComputerName'], {
                stderr: 'ignore',
                stdout: 'pipe',
            });
            const [exitCode, output] = await Promise.all([
                child.exited,
                new Response(child.stdout).text(),
            ]);
            const name = normalizeComputerName(output);
            if (exitCode === 0 && name) {
                return name;
            }
        } catch {
            return normalizeComputerName(hostname()) ?? 'Computer';
        }
    }

    return normalizeComputerName(hostname()) ?? 'Computer';
}

export function normalizeComputerName(value: string) {
    const name = value.trim().replace(/\.local$/iu, '');
    return name ? name.slice(0, maximumComputerNameLength) : null;
}
