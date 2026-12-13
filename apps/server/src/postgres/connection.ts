import { SQL } from 'bun';
import { type BunSQLDatabase, drizzle } from 'drizzle-orm/bun-sql';
import { describeDatabaseUrl } from './database-url.ts';
import * as schema from './schema.ts';

export type HausDatabase = BunSQLDatabase<typeof schema>;

export interface HausConnection {
    close(): Promise<void>;
    db: HausDatabase;
    health(): Promise<boolean>;
}

const poolSize = 10;

export async function connectHausDatabase(databaseUrl: string) {
    const queryClient = new SQL({ max: poolSize, url: databaseUrl });
    const transactionClient = new SQL({ max: poolSize, url: databaseUrl });

    try {
        await queryClient`SELECT 1`;
        await transactionClient`SELECT 1`;
    } catch (cause) {
        await Promise.allSettled([queryClient.close(), transactionClient.close()]);
        throw new Error(
            `Failed to connect to Haus PostgreSQL at ${describeDatabaseUrl(databaseUrl)}.`,
            { cause }
        );
    }

    const queries = drizzle(queryClient, { schema });
    const transactions = drizzle(transactionClient, { schema });

    return {
        close: async () => {
            await Promise.allSettled([queryClient.close(), transactionClient.close()]);
        },
        db: withIsolatedTransactions(queries, transactions),
        health: async () => {
            try {
                await queryClient`SELECT 1`;
                await transactionClient`SELECT 1`;
                return true;
            } catch {
                return false;
            }
        },
    } satisfies HausConnection;
}

function withIsolatedTransactions(queries: HausDatabase, transactions: HausDatabase) {
    return new Proxy(queries, {
        get: (target, property, receiver) =>
            property === 'transaction'
                ? transactions.transaction.bind(transactions)
                : Reflect.get(target, property, receiver),
    });
}
