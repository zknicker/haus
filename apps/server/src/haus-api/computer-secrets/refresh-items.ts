import {
    computerSecretsStatusSchema,
    vaultUseSchema,
    onePasswordIdSchema,
    onePasswordItemListSchema,
    onePasswordSecondaryFieldListSchema,
} from '@haus/api';
import { memberProcedure } from '../server/procedure.ts';
import { computerSecretsTargetSchema, relayComputerSecrets } from './relay.ts';

export const refreshComputerSecretItemsProcedure = memberProcedure
    .input(
        computerSecretsTargetSchema
            .extend({
                items: onePasswordItemListSchema,
                use: vaultUseSchema.optional(),
                secondaryFields: onePasswordSecondaryFieldListSchema,
                vaultId: onePasswordIdSchema,
            })
            .strict()
    )
    .output(computerSecretsStatusSchema)
    .mutation(({ ctx, input }) =>
        relayComputerSecrets(ctx, input, {
            items: input.items,
            kind: 'refresh-items',
            secondaryFields: input.secondaryFields,
            vaultId: input.vaultId,
            use: input.use,
        })
    );
