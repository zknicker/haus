import { customType } from 'drizzle-orm/pg-core';

export const bunJsonb = customType<{ data: unknown; driverData: unknown }>({
    dataType: () => 'jsonb',
});
