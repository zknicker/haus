import { computerSourceRevision, computerVersion } from '../build-identity.ts';
import { readProductionRelease } from '../update.ts';
import { type ComputerHelpRequest, renderComputerHelpPage } from './help.ts';
import { stdoutRenderer } from './render.ts';
import { readComputerUpdateStatus } from './update-check.ts';

const identity = { version: computerVersion };

export async function printComputerHeader(options: {
    dataRoot: string;
    updateStatus?: boolean;
}): Promise<boolean> {
    if (process.stdout.isTTY !== true) {
        return false;
    }
    console.log(stdoutRenderer.header(identity));
    if (options.updateStatus) {
        console.log(stdoutRenderer.updateStatusLine(await computeUpdateStatus(options.dataRoot)));
    }
    console.log('');
    return true;
}

export async function printComputerHelpPage(
    request: ComputerHelpRequest,
    options: { dataRoot: string; omitHeader?: boolean }
): Promise<void> {
    if (!options.omitHeader) {
        if (request.kind === 'global') {
            console.log(stdoutRenderer.banner(identity));
            if (process.stdout.isTTY === true) {
                console.log(
                    stdoutRenderer.updateStatusLine(await computeUpdateStatus(options.dataRoot))
                );
            }
        } else {
            console.log(stdoutRenderer.header(identity));
        }
        console.log('');
    }
    console.log(renderComputerHelpPage(request, stdoutRenderer));
    if (request.error) {
        process.exitCode = 1;
    }
}

async function computeUpdateStatus(dataRoot: string) {
    return await readComputerUpdateStatus({
        currentVersion: computerVersion,
        dataRoot,
        fetchLatestVersion: async (signal) =>
            (await readProductionRelease(undefined, { signal })).release.version,
        sourceRevision: computerSourceRevision,
    });
}
