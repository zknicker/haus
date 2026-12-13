import { ItemCard, ItemCardGroup } from '@heroui-pro/react';
import { Button, Separator } from '@heroui/react';

export function TriggerManageGroup({
    canTest,
    isRotating,
    isTesting,
    onRotate,
    onTest,
}: {
    canTest: boolean;
    isRotating: boolean;
    isTesting: boolean;
    onRotate: (() => void) | null;
    onTest: () => void;
}) {
    return (
        <ItemCardGroup variant="transparent">
            <ItemCardGroup.Header>
                <ItemCardGroup.Title>Manage</ItemCardGroup.Title>
            </ItemCardGroup.Header>
            <ItemCardGroup className="overflow-hidden">
                <ItemCard>
                    <ItemCard.Content>
                        <ItemCard.Title>Send a test fire</ItemCard.Title>
                    </ItemCard.Content>
                    <ItemCard.Action>
                        <Button
                            isDisabled={!canTest}
                            isPending={isTesting}
                            onPress={onTest}
                            size="sm"
                            type="button"
                            variant="secondary"
                        >
                            Test
                        </Button>
                    </ItemCard.Action>
                </ItemCard>
                {onRotate ? (
                    <>
                        <Separator />
                        <ItemCard>
                            <ItemCard.Content>
                                <ItemCard.Title>Rotate secret</ItemCard.Title>
                                <ItemCard.Description className="whitespace-normal">
                                    The current secret stops working immediately.
                                </ItemCard.Description>
                            </ItemCard.Content>
                            <ItemCard.Action>
                                <Button
                                    isDisabled={isRotating}
                                    onPress={onRotate}
                                    size="sm"
                                    type="button"
                                    variant="danger-soft"
                                >
                                    Rotate
                                </Button>
                            </ItemCard.Action>
                        </ItemCard>
                    </>
                ) : null}
            </ItemCardGroup>
        </ItemCardGroup>
    );
}
