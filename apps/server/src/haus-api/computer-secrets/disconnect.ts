import { computerSecretsStatusSchema, onePasswordIdSchema } from '@haus/api';
import { memberProcedure } from '../server/procedure.ts';
import { computerSecretsTargetSchema, relayComputerSecrets } from './relay.ts';

export const disconnectComputerSecretsProcedure = memberProcedure
    .input(computerSecretsTargetSchema.extend({ vaultId: onePasswordIdSchema }))
    .output(computerSecretsStatusSchema)
    .mutation(({ ctx, input }) =>
        relayComputerSecrets(ctx, input, { kind: 'disconnect', vaultId: input.vaultId })
    );
