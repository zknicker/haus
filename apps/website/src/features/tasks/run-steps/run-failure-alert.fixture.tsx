import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { RunFailureAlert } from './run-failure-alert.tsx';

function Fixture() {
    const [stepsOpened, setStepsOpened] = React.useState(0);
    return (
        <>
            <RunFailureAlert
                notice={{
                    description: null,
                    detail: 'API Error: 529 {"error":{"message":"Overloaded"}}',
                    kind: 'failed',
                    showsOutput: true,
                    title: 'Overloaded',
                }}
                onShowOutput={() => setStepsOpened((count) => count + 1)}
            />
            <output>{`Steps opened ${stepsOpened}`}</output>
        </>
    );
}

const root = document.getElementById('root');
if (!root) {
    throw new Error('Root element not found.');
}
createRoot(root).render(<Fixture />);
