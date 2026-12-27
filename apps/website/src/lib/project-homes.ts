import { type Agent, type Project, projectErrorCodeSchema } from '@haus/api';

export interface CaptainCandidate {
    agent: Agent;
    home: Project;
}

export function agentHomeProject(projects: readonly Project[], agentId: string) {
    return projects.find((project) => project.homeAgentIds.includes(agentId));
}

export function activeProjects(projects: readonly Project[], except?: string) {
    return projects.filter((project) => !project.archivedAt && project.id !== except);
}

export function matchesProjectSearch(name: string, input: string) {
    return name.toLowerCase().includes(input.trim().toLowerCase());
}

export function projectCaptains(
    projects: readonly Project[],
    agents: readonly Agent[],
    projectId: string
) {
    const agentsById = new Map(agents.map((agent) => [agent.id, agent]));
    const project = projects.find((candidate) => candidate.id === projectId);
    const candidates: CaptainCandidate[] = projects
        .filter((home) => home.id !== projectId)
        .flatMap((home) =>
            home.homeAgentIds.flatMap((agentId) => {
                const agent = agentsById.get(agentId);
                return agent ? [{ agent, home }] : [];
            })
        );
    const captains: Agent[] = (project?.homeAgentIds ?? []).flatMap((agentId) => {
        const agent = agentsById.get(agentId);
        return agent ? [agent] : [];
    });
    return { candidates, captains };
}

export function projectRefusalCode(error: unknown) {
    const project = (error as { data?: { project?: { code?: unknown } } } | null)?.data?.project;
    const parsed = projectErrorCodeSchema.safeParse(project?.code);
    return parsed.success ? parsed.data : null;
}
