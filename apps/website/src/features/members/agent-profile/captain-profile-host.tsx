import { useLoadedModule } from '../../../lib/loaded-module.ts';
import { serverRouteModules } from '../../../routes/app/server-route-modules.ts';
import { closeCaptainProfile, useCaptainProfileTarget } from './captain-profile-store.ts';

interface CaptainProfileHostProps {
    onDeleted: () => void;
    slug: string;
}

export function CaptainProfileHost(props: CaptainProfileHostProps) {
    const { agentId, open } = useCaptainProfileTarget();
    return agentId ? <LoadedCaptainProfile {...props} agentId={agentId} open={open} /> : null;
}

function LoadedCaptainProfile(props: CaptainProfileHostProps & { agentId: string; open: boolean }) {
    const profile = useLoadedModule(serverRouteModules.captainProfile);
    return profile ? (
        <profile.CaptainProfileModal
            {...props}
            onOpenChange={(open) => {
                if (!open) {
                    closeCaptainProfile();
                }
            }}
        />
    ) : null;
}
