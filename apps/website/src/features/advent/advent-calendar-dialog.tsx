import { Modal } from '@heroui/react';
import { AdventCalendar } from './advent-calendar.tsx';
import type { AdventSeason } from './advent-season.ts';

export function AdventCalendarDialog({
    onClose,
    season,
    serverId,
}: {
    onClose: () => void;
    season: AdventSeason;
    serverId: string;
}) {
    return (
        <Modal.Backdrop isDismissable isOpen onOpenChange={(open) => !open && onClose()}>
            <Modal.Container scroll="outside" size="md">
                <Modal.Dialog>
                    <Modal.CloseTrigger />
                    <Modal.Header>
                        <Modal.Heading>Advent · December</Modal.Heading>
                        <p>Your year in Haus</p>
                    </Modal.Header>
                    <Modal.Body>
                        <AdventCalendar season={season} serverId={serverId} />
                    </Modal.Body>
                </Modal.Dialog>
            </Modal.Container>
        </Modal.Backdrop>
    );
}
