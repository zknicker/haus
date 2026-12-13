import * as React from 'react';
import { useAgentAppearances } from '../../hooks/members/use-agents.ts';
import { useHumanDirectory } from '../../hooks/servers/use-human-directory.ts';
import { artifactCreatorDirectory } from './artifact-creators.ts';

export function useArtifactCreatorDirectory(serverId: string) {
    const agents = useAgentAppearances(serverId);
    const humans = useHumanDirectory(serverId);
    return React.useMemo(() => artifactCreatorDirectory(agents, humans), [agents, humans]);
}
