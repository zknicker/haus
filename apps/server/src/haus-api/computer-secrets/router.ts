import { createRouter } from '../trpc.ts';
import { connectComputerSecretsProcedure } from './connect.ts';
import { disconnectComputerSecretsProcedure } from './disconnect.ts';
import { refreshComputerSecretItemsProcedure } from './refresh-items.ts';

export const computerSecretsRouter = createRouter({
    connect: connectComputerSecretsProcedure,
    disconnect: disconnectComputerSecretsProcedure,
    refreshItems: refreshComputerSecretItemsProcedure,
});
