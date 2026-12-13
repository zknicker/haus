import { stopAttachmentDaemon, validate } from './attachment-daemons.ts';
import { computerSourceRevision, computerVersion } from './build-identity.ts';
import { printIncompleteCommand } from './cli-incomplete-command.ts';
import {
    runUpgrade,
    runLogout,
    runStart,
    runStop,
    runRestart,
    runAttachmentDaemonCommand,
} from './cli-service-commands.ts';
import { printComputerHeader, printComputerHelpPage } from './cli/chrome.ts';
import { resolveComputerHelpRequest } from './cli/help.ts';
import { stdoutRenderer } from './cli/render.ts';
import { runRepoCommand } from './cli/repo-command.ts';
import { dataRoot, serverOrigin, listAttachments } from './computer-cli-context.ts';
import {
    doctorComputer,
    formatComputerStatus,
    formatDoctor,
    readComputerLogs,
    readComputerStatus,
} from './diagnostics.ts';
import { runInternalCommand } from './internal-commands.ts';
import { runComputerLogin } from './login.ts';
import { installResidentService } from './resident-service.ts';
import { attachServer, resumeOrSetupServer, serverSlugFromTarget } from './server-attach.ts';
import { computerProtocolVersion } from './update-contract.ts';
import { saveOpenRouterManagementKey } from './usage/openrouter-settings.ts';
import { runWorkspaceMaintenance } from './workspace-volumes/command.ts';

const headerCommands: Record<string, { updateStatus: boolean }> = {
    attach: { updateStatus: false },
    'configure-openrouter': { updateStatus: false },
    doctor: { updateStatus: true },
    install: { updateStatus: false },
    login: { updateStatus: false },
    logout: { updateStatus: false },
    logs: { updateStatus: false },
    restart: { updateStatus: false },
    setup: { updateStatus: false },
    start: { updateStatus: false },
    status: { updateStatus: true },
    stop: { updateStatus: false },
    upgrade: { updateStatus: false },
};

type ServiceCommand = (target: string | undefined, headerPrinted: boolean) => Promise<void>;

const serviceCommands = new Map<string, ServiceCommand>([
    ['upgrade', runUpgrade],
    ['logout', runLogout],
    ['start', runStart],
    ['stop', runStop],
    ['restart', runRestart],
    ['__attachment-daemon', runAttachmentDaemonCommand],
]);

export async function main(args: string[]) {
    const [command, target] = args;
    if (await runInternalCommand(args)) {
        return;
    }
    const helpRequest = resolveComputerHelpRequest(args);
    if (helpRequest) {
        await printComputerHelpPage(helpRequest, { dataRoot });
        return;
    }
    if (command === 'workspace-migrate' || command === 'workspace-compact') {
        const result = await runWorkspaceMaintenance({
            command,
            dataRoot,
            target,
            agentId: args[2],
        });
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
        return;
    }
    const headerPrinted = await printCommandHeader(command);
    const serviceCommand = serviceCommands.get(command ?? '');
    if (serviceCommand) {
        await serviceCommand(target, headerPrinted);
        return;
    }
    if (command === 'install') {
        await Promise.all((await listAttachments()).map(stopAttachmentDaemon));
        await installResidentService(dataRoot);
        console.log(stdoutRenderer.ok('Haus Computer resident service installed.'));
        return;
    }
    if (command === '--version' || command === 'version') {
        printVersion();
        return;
    }
    if (command === 'status') {
        console.log(formatComputerStatus(await readComputerStatus(dataRoot), stdoutRenderer));
        return;
    }
    if (command === 'doctor') {
        await printDoctor();
        return;
    }
    if (command === 'logs') {
        await printLogs(target);
        return;
    }
    if (command === 'configure-openrouter') {
        await configureOpenRouter();
        return;
    }
    if (command === 'login') {
        await runComputerLogin({
            dataRoot,
            replace: target === '--replace',
            serverOrigin,
        });
        return;
    }
    if (command === 'repo') {
        await runRepoCommand(args.slice(1), {
            dataRoot,
            listAttachments,
            print: (line) => console.log(line),
            render: stdoutRenderer,
        });
        return;
    }
    if (command === 'attach' || command === 'setup') {
        await runAttachOrSetup(command, target, headerPrinted);
        return;
    }
    await printComputerHelpPage(
        { error: `Unknown command "${command}".`, kind: 'global' },
        { dataRoot }
    );
}

async function runAttachOrSetup(
    command: 'attach' | 'setup',
    target: string | undefined,
    headerPrinted: boolean
) {
    if (!target?.startsWith('/')) {
        await printIncompleteCommand(command, headerPrinted);
        return;
    }
    const run = command === 'attach' ? attachServer : resumeOrSetupServer;
    await run(serverSlugFromTarget(target));
}

function printCommandHeader(command: string | undefined) {
    return command !== undefined && command in headerCommands
        ? printComputerHeader({
              dataRoot,
              updateStatus: headerCommands[command]?.updateStatus === true,
          })
        : false;
}

function printVersion() {
    if (process.stdout.isTTY === true) {
        console.log(
            `${stdoutRenderer.header({ version: computerVersion })} ${stdoutRenderer.hint(
                `protocol ${computerProtocolVersion} · revision ${computerSourceRevision}`
            )}`
        );
        return;
    }
    console.log(
        JSON.stringify({
            protocolVersion: computerProtocolVersion,
            sourceRevision: computerSourceRevision,
            version: computerVersion,
        })
    );
}

async function printDoctor() {
    const result = await doctorComputer(dataRoot, validate);
    console.log(formatDoctor(result, stdoutRenderer));
    if (!result.healthy) {
        process.exitCode = 1;
    }
}

async function printLogs(target: string | undefined) {
    const requestedLines = Number.parseInt(target ?? '200', 10);
    process.stdout.write(
        await readComputerLogs(
            dataRoot,
            Number.isSafeInteger(requestedLines) ? requestedLines : 200
        )
    );
}

async function configureOpenRouter() {
    await saveOpenRouterManagementKey(dataRoot, await Bun.stdin.text());
    console.log(stdoutRenderer.ok('OpenRouter account usage is configured on this Haus Computer.'));
}
