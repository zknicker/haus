import { herouiOverlayState } from './heroui-overlay-state.mjs';
import { testRule } from './rule-tester.mjs';

const heroui = "import { AlertDialog, Drawer, Modal } from '@heroui/react';\n";

testRule(
    'heroui-overlay-state',
    herouiOverlayState,
    {
        valid: [
            `${heroui}<Modal.Backdrop isOpen={open} onOpenChange={setOpen}><Modal.Container /></Modal.Backdrop>`,
            `${heroui}<Modal><Modal.Trigger /><Modal.Backdrop /></Modal>`,
            `${heroui}<Modal isOpen={open}><Modal.Trigger /><Modal.Backdrop /></Modal>`,
            "import { Modal } from 'react-aria-components';\n<Modal isOpen={open} />",
        ],
        invalid: [
            {
                code: `${heroui}<AlertDialog isOpen={open}><AlertDialog.Backdrop isDismissable /></AlertDialog>`,
                errors: [{ messageId: 'stateOnRoot' }],
            },
            {
                code: `${heroui}<Drawer isOpen onOpenChange={close}><Drawer.Backdrop /></Drawer>`,
                errors: [{ messageId: 'stateOnRoot' }],
            },
            {
                code: `${heroui}<Modal isOpen={open}><Modal.Backdrop><AlertDialog><AlertDialog.Trigger /></AlertDialog></Modal.Backdrop></Modal>`,
                errors: [{ messageId: 'stateOnRoot' }],
            },
        ],
    },
    'tsx'
);
