export function describeDatabaseUrl(databaseUrl: string): string {
    try {
        const url = new URL(databaseUrl);

        url.password = '';
        url.username = '';
        return url.toString();
    } catch {
        return 'the configured PostgreSQL database';
    }
}
