import type { Agent } from '@haus/api';
import { Modal } from '@heroui/react';
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { TrpcTestProvider } from '../../test-support/trpc-test-provider.tsx';
import type { ReportedComputer } from './agent-creation-contract.ts';
import { AgentCreationForm } from './agent-creation-form.tsx';

const laptop: ReportedComputer = {
    id: 'cmp_laptop',
    inventory: {
        runtimes: [
            {
                id: 'claude-code',
                label: 'Claude Code',
                models: [
                    { id: 'claude-opus-5-5', label: 'Opus' },
                    { id: 'claude-haiku-5-5', label: 'Haiku' },
                ],
            },
        ],
    },
    label: 'Laptop',
};

const studio: ReportedComputer = {
    id: 'cmp_studio',
    inventory: {
        runtimes: [{ id: 'codex', label: 'Codex', models: [{ id: 'gpt-6.1-sol', label: 'Sol' }] }],
    },
    label: 'Studio',
};

const cove = {
    computerId: 'cmp_studio',
    desiredModelId: 'gpt-6.1-sol',
    desiredReasoningEffort: 'high',
    desiredRuntimeId: 'codex',
} as unknown as Agent;

function CreationForm() {
    const [agents, setAgents] = React.useState<readonly Agent[]>([]);
    React.useEffect(() => {
        const loadCaptains = () => setAgents([cove]);
        window.addEventListener('captains-loaded', loadCaptains);
        return () => window.removeEventListener('captains-loaded', loadCaptains);
    }, []);
    return (
        <Modal.Backdrop isOpen>
            <Modal.Container>
                <Modal.Dialog aria-label="New Captain">
                    <AgentCreationForm
                        agents={agents}
                        error={null}
                        isPending={false}
                        onCreated={() => undefined}
                        onSubmit={async () => ({ agentId: 'agt_1' })}
                        reported={[laptop, studio]}
                        serverId="srv_1"
                    />
                </Modal.Dialog>
            </Modal.Container>
        </Modal.Backdrop>
    );
}

const root = document.getElementById('root');
if (!root) {
    throw new Error('Root element not found.');
}
createRoot(root).render(
    <TrpcTestProvider>
        <CreationForm />
    </TrpcTestProvider>
);
