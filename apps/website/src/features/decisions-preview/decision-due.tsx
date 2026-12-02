import { Chip } from '@heroui/react';
import type { Decision } from './decisions.fixture.ts';

export function DecisionDue({ due }: { due: Decision['due'] }) {
    if (!due) {
        return null;
    }
    return (
        <Chip color={due === 'past' ? 'danger' : 'warning'} size="sm" variant="soft">
            {due === 'past' ? 'Past due' : 'Due tonight'}
        </Chip>
    );
}

export function decisionSourceLine(decision: Decision, captainName: string) {
    const source = decision.crewTask
        ? `${captainName}'s crew · ${decision.crewTask}`
        : [captainName, decision.source].filter(Boolean).join(' · ');
    return `${source} · ${decision.age}`;
}
