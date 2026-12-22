import { issueCodeSchema } from '@haus/api';
import { Drawer } from '@heroui/react';
import { useSearchParams } from 'react-router-dom';
import { useSetSearchParam } from './issue-filter-select.tsx';
import { IssueBandControls, IssuePage } from './issue-page.tsx';

export function useInspectIssue() {
    const setParam = useSetSearchParam();
    return ({ code }: { code: string }) => setParam('issue', code);
}

export function IssueDrawer() {
    const [params] = useSearchParams();
    const setParam = useSetSearchParam();
    const code = issueCodeSchema.safeParse(params.get('issue')).data;
    return (
        <Drawer.Backdrop
            isDismissable
            isOpen={Boolean(code)}
            onOpenChange={(open) => {
                if (!open) {
                    setParam('issue', null);
                }
            }}
        >
            <Drawer.Content placement="right">
                <Drawer.Dialog className="drawer__dialog--issue" aria-label="Issue details">
                    <Drawer.CloseTrigger />
                    {code ? (
                        <>
                            <Drawer.Header>
                                <Drawer.Heading>Issue</Drawer.Heading>
                                <IssueBandControls code={code} />
                            </Drawer.Header>
                            <Drawer.Body>
                                <IssuePage code={code} key={code} />
                            </Drawer.Body>
                        </>
                    ) : null}
                </Drawer.Dialog>
            </Drawer.Content>
        </Drawer.Backdrop>
    );
}
