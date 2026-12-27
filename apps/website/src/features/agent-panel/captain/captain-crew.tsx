import type { Agent } from '@haus/api';
import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { useRelativeNow } from '../../../components/time/relative-time.tsx';
import { useIssueList } from '../../../hooks/issues/use-issue-list.ts';
import { captainIssueFilters } from '../../../hooks/members/captain-panel-reads.ts';
import { useCaptainCrew } from '../../../hooks/tasks/use-captain-crew.ts';
import type { ServerDetail } from '../../../lib/haus-server.tsx';
import { taskRoute, tasksRoute } from '../../servers/server-routes.ts';
import { TaskActivityGlyph } from '../../tasks/task-activity-glyph.tsx';
import { taskPullRequest } from '../../tasks/task-progress.ts';
import { taskAge } from '../../tasks/tasks-page-model.ts';
import {
    CaptainListGroup,
    CaptainListRow,
    CaptainListRows,
    useCaptainListCollapse,
} from '../captain-list.tsx';
import { crewRowTitle, issueCodeByTask } from './captain-model.ts';
import { CrewPullRequest } from './crew-pull-request.tsx';

export function CaptainCrew({ agent, server }: { agent: Agent; server: ServerDetail }) {
    const navigate = useNavigate();
    const now = useRelativeNow(60_000);
    const crew = useCaptainCrew(server.id, agent.id);
    const filters = captainIssueFilters(agent.id);
    const assigned = useIssueList(server.id, filters.assigned).data;
    const filed = useIssueList(server.id, filters.filed).data;
    const codes = React.useMemo(
        () => issueCodeByTask([...(assigned ?? []), ...(filed ?? [])]),
        [assigned, filed]
    );
    const collapse = useCaptainListCollapse();
    if (!crew || crew.length === 0) {
        return null;
    }

    return (
        <CaptainListGroup
            collapse={collapse}
            count={crew.length}
            title="Tasks"
            action={{
                label: 'All tasks',
                onPress: () =>
                    navigate(`${tasksRoute(server.slug)}?captain=${encodeURIComponent(agent.id)}`),
            }}
        >
            <CaptainListRows
                label="Tasks"
                onAction={(id) => {
                    const task = crew.find((candidate) => candidate.id === id);
                    if (task) {
                        navigate(taskRoute(server.slug, task.shortId));
                    }
                }}
            >
                {crew.map((task) => {
                    const pull = taskPullRequest(task);
                    return (
                        <CaptainListRow
                            age={taskAge(task, now)}
                            glyph={<TaskActivityGlyph task={task} />}
                            id={task.id}
                            key={task.id}
                            lead={codes.get(task.id)}
                            note={pull ? <CrewPullRequest pull={pull} /> : null}
                            opensPlace
                            textValue={crewRowTitle(task.title, codes.get(task.id))}
                            title={task.title}
                        />
                    );
                })}
            </CaptainListRows>
        </CaptainListGroup>
    );
}
