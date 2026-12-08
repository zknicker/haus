import { herouiDialog } from './heroui-dialog.mjs';
import { testRule } from './rule-tester.mjs';

testRule(
    'heroui-dialog',
    herouiDialog,
    {
        valid: [
            '<Modal.Dialog><Modal.Body><Form id="f" /></Modal.Body><Modal.Footer><Button form="f" /></Modal.Footer></Modal.Dialog>',
            '<Form><Fieldset /></Form>',
            '<><Form /><Drawer.Footer /></>',
            '<Modal.Backdrop isDismissable isOpen onOpenChange={close} />',
            '<AlertDialog.Backdrop isDismissable={!pending} isOpen={open} />',
            '<Modal.Backdrop {...overlay} />',
            '<Drawer.Backdrop isOpen={open} onOpenChange={setOpen} />',
        ],
        invalid: [
            {
                code: '<Form><Modal.Body /><Modal.Footer /></Form>',
                errors: [{ messageId: 'formWrapsDialog' }],
            },
            {
                code: '<Form><Drawer.Content><Drawer.Footer><Button /></Drawer.Footer></Drawer.Content></Form>',
                errors: [{ messageId: 'formWrapsDialog' }],
            },
            {
                code: '<Form><AlertDialog.Footer /><AlertDialog.Footer /></Form>',
                errors: [{ messageId: 'formWrapsDialog' }],
            },
            {
                code: '<Modal.Backdrop isOpen onOpenChange={close}><Modal.Container /></Modal.Backdrop>',
                errors: [{ messageId: 'undismissable', data: { name: 'Modal.Backdrop' } }],
            },
            {
                code: '<AlertDialog.Backdrop isOpen={open} isKeyboardDismissDisabled />',
                errors: [{ messageId: 'undismissable', data: { name: 'AlertDialog.Backdrop' } }],
            },
        ],
    },
    'tsx'
);
