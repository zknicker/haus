import {
    computerSecretsStatusSchema,
    vaultUseSchema,
    onePasswordAccountSchema,
    onePasswordItemListSchema,
    onePasswordSecondaryFieldListSchema,
    onePasswordServiceAccountNameSchema,
    onePasswordServiceAccountTokenSchema,
    onePasswordVaultSchema,
} from '@haus/api';
import { memberProcedure } from '../server/procedure.ts';
import { computerSecretsTargetSchema, relayComputerSecrets } from './relay.ts';

export const connectComputerSecretsProcedure = memberProcedure
    .input(
        computerSecretsTargetSchema
            .extend({
                account: onePasswordAccountSchema,
                items: onePasswordItemListSchema,
                use: vaultUseSchema,
                secondaryFields: onePasswordSecondaryFieldListSchema,
                serviceAccountName: onePasswordServiceAccountNameSchema,
                token: onePasswordServiceAccountTokenSchema,
                vault: onePasswordVaultSchema,
            })
            .strict()
    )
    .output(computerSecretsStatusSchema)
    .mutation(({ ctx, input }) => {
        const { computerId, serverId, ...connection } = input;
        return relayComputerSecrets(
            ctx,
            { computerId, serverId },
            { ...connection, kind: 'connect' }
        );
    });
