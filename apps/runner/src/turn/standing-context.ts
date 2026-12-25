import { formatMemoryBlock, formatRulesBlock, type planRulesDelivery } from '@haus/agent-prompt';
import type { readAgentContext } from './agent-context.ts';
import { joinBlocks, type planMemoryDelivery } from './instructions.ts';
import type { StandingContext } from './runtime-driver.ts';

export function standingContext(input: {
    carried: string | null;
    current: Pick<Awaited<ReturnType<typeof readAgentContext>>, 'memory' | 'rules'>;
    memory: ReturnType<typeof planMemoryDelivery>;
    rules: ReturnType<typeof planRulesDelivery>;
}) {
    const { current, memory, rules } = input;
    const announced = current.rules.filter(
        (file) => file.content !== null || Object.hasOwn(rules.priorReceipts, file.path)
    );
    const context: StandingContext = {
        changes: joinBlocks([rules.block, memory.block]),
        current: {
            conversation: input.carried,
            memory: current.memory === null ? null : formatMemoryBlock(current.memory),
            rules: formatRulesBlock(announced),
        },
    };
    return context;
}
