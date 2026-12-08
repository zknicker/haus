import { useSearchParams } from 'react-router-dom';

const githubSetupParam = 'github_setup';

export function useGithubSetupOutcome() {
    const [searchParams, setSearchParams] = useSearchParams();
    const outcome = searchParams.get(githubSetupParam);

    return {
        dismiss: () =>
            setSearchParams(
                (current) => {
                    const next = new URLSearchParams(current);
                    next.delete(githubSetupParam);
                    return next;
                },
                { replace: true }
            ),
        outcome: outcome && outcome.length > 0 ? outcome : null,
    };
}
