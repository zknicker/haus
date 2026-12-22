import { Modal } from '@heroui/react';
import { useAgent } from '../../../hooks/members/use-agent.ts';
import { useServer } from '../../../hooks/servers/use-server.ts';
import { dropCaptainDrafts } from './captain-drafts.ts';
import { CaptainProfileForm } from './captain-profile-form.tsx';

export function CaptainProfileModal({
    agentId,
    onDeleted,
    onOpenChange,
    open,
    slug,
}: {
    agentId: string;
    onDeleted: () => void;
    onOpenChange: (open: boolean) => void;
    open: boolean;
    slug: string;
}) {
    const server = useServer(slug, open).data;
    const agent = useAgent(server?.id ?? '', server ? agentId : undefined).data;

    return (
        <Modal.Backdrop
            isDismissable
            isOpen={open}
            onOpenChange={(next) => {
                if (!next) {
                    dropCaptainDrafts(agentId);
                }
                onOpenChange(next);
            }}
        >
            <Modal.Container scroll="inside" size="md">
                <Modal.Dialog aria-label="Captain">
                    <Modal.CloseTrigger />
                    {agent && server ? (
                        <CaptainProfileForm
                            agent={agent}
                            key={agent.id}
                            onClose={() => onOpenChange(false)}
                            onDeleted={() => {
                                onOpenChange(false);
                                onDeleted();
                            }}
                            server={server}
                        />
                    ) : (
                        <Modal.Body>
                            <div aria-busy="true" className="min-h-64" />
                        </Modal.Body>
                    )}
                </Modal.Dialog>
            </Modal.Container>
        </Modal.Backdrop>
    );
}
