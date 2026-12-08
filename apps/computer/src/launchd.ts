export const computerServiceLabel = 'com.haus.computer';

interface LaunchdService {
    domain: string;
    label: string;
    plistPath: string;
    run(args: string[]): number;
}

export function runsInsideLaunchdJob(label: string, env: Record<string, string | undefined>) {
    return env.XPC_SERVICE_NAME === label;
}

export function replaceLaunchdService(input: LaunchdService) {
    const bootoutExitCode = input.run(['bootout', input.domain, input.plistPath]);
    if (bootoutExitCode !== 0 && input.run(['print', `${input.domain}/${input.label}`]) === 0) {
        throw new Error('Could not replace Haus Computer service.');
    }
    if (input.run(['bootstrap', input.domain, input.plistPath]) !== 0) {
        throw new Error('Could not start Haus Computer service.');
    }
}

export function startLaunchdService(input: LaunchdService) {
    const target = `${input.domain}/${input.label}`;
    const started =
        input.run(['print', target]) === 0
            ? input.run(['kickstart', target])
            : input.run(['bootstrap', input.domain, input.plistPath]);
    if (started !== 0) {
        throw new Error('Could not start Haus Computer service.');
    }
}

export function restartLaunchdService(input: LaunchdService & { insideJob: boolean }) {
    if (!input.insideJob) {
        replaceLaunchdService(input);
        return;
    }
    if (input.run(['kickstart', '-k', `${input.domain}/${input.label}`]) !== 0) {
        throw new Error('Could not restart Haus Computer service.');
    }
}
