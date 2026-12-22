import { issueCodeSchema } from '@haus/api';
import { Drawer } from '@heroui/react';
import { useSearchParams } from 'react-router-dom';
import { useHeld } from '../../hooks/use-held.ts';
import { useSetSearchParam } from './issue-filter-select.tsx';
import { IssueBandControls, IssuePage } from './issue-page.tsx';

export function useInspectIssue() {
    const setParam = useSetSearchParam();
    return ({ code }: { code: string }) => setParam('issue', code);
}

export function IssueDrawer() {
    const [params] = useSearchParams();
    const setParam = useSetSearchParam();
    const code = issueCodeSchema.safeParse(params.get('issue')).data ?? null;
    const shown = useHeld(code);
    return (
        <Drawer.Backdrop
            isDismissable
            isOpen={code !== null}
            onOpenChange={(open) => {
                if (!open) {
                    setParam('issue', null);
                }
            }}
        >
            <Drawer.Content placement="right">
                <Drawer.Dialog className="drawer__dialog--issue" aria-label="Issue details">
                    {shown ? (
                        <>
                            <Drawer.Header>
                                <Drawer.Heading>Issue</Drawer.Heading>
                                <IssueBandControls code={shown} />
                                <Drawer.CloseTrigger />
                            </Drawer.Header>
                            <Drawer.Body>
                                <IssuePage code={shown} key={shown} />
                            </Drawer.Body>
                        </>
                    ) : null}
                </Drawer.Dialog>
            </Drawer.Content>
        </Drawer.Backdrop>
    );
}
