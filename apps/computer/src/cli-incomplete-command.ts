import { printComputerHelpPage } from './cli/chrome.ts';
import { findComputerCommandHelp } from './cli/help.ts';
import { dataRoot } from './computer-cli-context.ts';

export async function printIncompleteCommand(name: string, omitHeader: boolean) {
    const command = findComputerCommandHelp(name);
    if (!command) {
        throw new Error(`Unknown command "${name}".`);
    }
    await printComputerHelpPage(
        { command, error: `${name} needs a Server address such as /hq.`, kind: 'command' },
        { dataRoot, omitHeader }
    );
}
