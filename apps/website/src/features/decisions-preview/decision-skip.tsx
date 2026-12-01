import { Button, Input, Label, Popover, TextField } from '@heroui/react';

export function DecisionSkip({
    isOpen,
    onHide,
    onOpenChange,
}: {
    isOpen: boolean;
    onHide: () => void;
    onOpenChange: (open: boolean) => void;
}) {
    return (
        <Popover isOpen={isOpen} onOpenChange={onOpenChange}>
            <Button size="sm" variant="ghost">
                Skip, this didn't need me
            </Button>
            <Popover.Content className="w-72" placement="bottom start">
                <Popover.Dialog>
                    <form
                        className="flex flex-col gap-3"
                        onSubmit={(event) => {
                            event.preventDefault();
                            onOpenChange(false);
                            onHide();
                        }}
                    >
                        <TextField autoFocus name="reason">
                            <Label>Why didn't this need you?</Label>
                            <Input placeholder="Optional" />
                        </TextField>
                        <Button className="self-end" size="sm" type="submit" variant="primary">
                            Hide
                        </Button>
                    </form>
                </Popover.Dialog>
            </Popover.Content>
        </Popover>
    );
}
