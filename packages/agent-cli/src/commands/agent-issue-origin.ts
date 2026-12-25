import { AgentCliError } from '../agent-error.ts';
import type { ParsedArgs } from '../parse.ts';
import { assertAgentTarget } from './agent-command-utils.ts';

export function issueOriginValues(args: ParsedArgs) {
    const target = args.values['--target'];
    const from = args.values['--from'];
    if (target === undefined && from === undefined) {
        return {};
    }
    if (target === undefined || from === undefined) {
        throw new AgentCliError(
            'INVALID_ARG',
            '--target and --from go together: the chat someone asked you in, and their message there.',
            {
                nextAction:
                    'haus issue create --project TECH --assignee @forge --title <text> --target "#product" --from 1a2b3c4d',
            }
        );
    }
    assertAgentTarget(target);
    return { from, target };
}
