import * as React from 'react';
import { closeCaptainProfile, useCaptainProfileTarget } from './captain-profile-store.ts';

const LazyCaptainProfileModal = React.lazy(async () => ({
    default: (await import('./captain-profile-modal.tsx')).CaptainProfileModal,
}));

export function CaptainProfileHost({ onDeleted, slug }: { onDeleted: () => void; slug: string }) {
    const target = useCaptainProfileTarget();
    if (!target.agentId) {
        return null;
    }
    return (
        <React.Suspense fallback={null}>
            <LazyCaptainProfileModal
                agentId={target.agentId}
                onDeleted={onDeleted}
                onOpenChange={(open) => {
                    if (!open) {
                        closeCaptainProfile();
                    }
                }}
                open={target.open}
                slug={slug}
            />
        </React.Suspense>
    );
}
