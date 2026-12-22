import { AlertDialog, Button } from '@heroui/react';

export function SkillDeleteDialog({
    isOpen,
    isPending,
    name,
    onDelete,
    onOpenChange,
}: {
    isOpen: boolean;
    isPending: boolean;
    name: string | undefined;
    onDelete: () => void;
    onOpenChange: (open: boolean) => void;
}) {
    return (
        <AlertDialog.Backdrop isDismissable isOpen={isOpen} onOpenChange={onOpenChange}>
            <AlertDialog.Container size="sm">
                <AlertDialog.Dialog>
                    <AlertDialog.Header>
                        <AlertDialog.Icon status="danger" />
                        <AlertDialog.Heading>Delete {name ?? 'this skill'}?</AlertDialog.Heading>
                    </AlertDialog.Header>
                    <AlertDialog.Body>
                        This permanently removes this Captain’s independent skill bundle. The
                        original host skill is not changed.
                    </AlertDialog.Body>
                    <AlertDialog.Footer>
                        <Button slot="close" variant="secondary">
                            Keep Skill
                        </Button>
                        <Button
                            isPending={isPending}
                            onPress={onDelete}
                            type="button"
                            variant="danger"
                        >
                            Delete Skill
                        </Button>
                    </AlertDialog.Footer>
                </AlertDialog.Dialog>
            </AlertDialog.Container>
        </AlertDialog.Backdrop>
    );
}
