#!/usr/bin/env bun
import { reopenResidentService } from './attachment-daemons.ts';
import { main } from './cli-commands.ts';
import { cliColorsEnabled, createCliRenderer } from './cli/render.ts';
import { runningComputerApp } from './computer-app.ts';

if (import.meta.main) {
    try {
        const args = process.argv.slice(2);
        const reopened =
            args.length === 0 && runningComputerApp() !== null && process.stdout.isTTY !== true;
        await (reopened ? reopenResidentService() : main(args));
    } catch (error) {
        const stderrRenderer = createCliRenderer({
            colors: cliColorsEnabled(process.env, process.stderr.isTTY === true),
        });
        console.error(stderrRenderer.fail(error instanceof Error ? error.message : String(error)));
        process.exitCode = 1;
    }
}
