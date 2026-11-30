import { Alert } from '@heroui/react';
import type { ReactNode } from 'react';
import { type ServerGithubProblem, serverGithubProblemText } from './repos-page-status.ts';

export function ServerGithubBanner({
    action,
    problem,
}: {
    action?: ReactNode;
    problem: ServerGithubProblem;
}) {
    const text = serverGithubProblemText(problem);
    return (
        <Alert status={problem.kind === 'unavailable' ? 'default' : 'warning'}>
            <Alert.Indicator />
            <Alert.Content>
                <Alert.Title>{text.title}</Alert.Title>
                <Alert.Description>{text.description}</Alert.Description>
            </Alert.Content>
            {action}
        </Alert>
    );
}
