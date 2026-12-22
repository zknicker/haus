import { Drawer } from '@heroui/react';
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { TabOverlays } from './tab-overlays.tsx';

function TabOverlaysFixture() {
    const [visible, setVisible] = React.useState(true);
    React.useEffect(() => {
        const toggle = (event: KeyboardEvent) => event.key === 'F2' && setVisible((now) => !now);
        window.addEventListener('keydown', toggle);
        return () => window.removeEventListener('keydown', toggle);
    }, []);
    return (
        <>
            <p>{visible ? 'Work tab' : 'Pull request tab'}</p>
            <TabOverlays visible={visible}>
                <React.Activity mode={visible ? 'visible' : 'hidden'}>
                    <div>
                        <IssuePanel />
                    </div>
                </React.Activity>
            </TabOverlays>
        </>
    );
}

function IssuePanel() {
    const [isOpen, setOpen] = React.useState(true);
    return (
        <Drawer.Backdrop isDismissable isOpen={isOpen} onOpenChange={setOpen}>
            <Drawer.Content placement="right">
                <Drawer.Dialog aria-label="Issue details">
                    <Drawer.CloseTrigger />
                    <Drawer.Body>Ship avatar uploads</Drawer.Body>
                </Drawer.Dialog>
            </Drawer.Content>
        </Drawer.Backdrop>
    );
}

const mount = document.querySelector('#root');
if (mount) {
    createRoot(mount).render(<TabOverlaysFixture />);
}
