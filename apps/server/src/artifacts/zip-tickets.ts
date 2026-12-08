import { randomBytes } from 'node:crypto';
import { type ArtifactZipInput, artifactZipLinkSeconds } from '@haus/api';
import type { ArtifactActor } from './access.ts';

export interface ZipTicket {
    actor: ArtifactActor;
    expiresAt: Date;
    selection: Pick<ArtifactZipInput, 'paths' | 'root'>;
}

export const zipTicketPattern = /^[\w-]{32}$/u;

export function createZipTickets(now: () => number = Date.now) {
    const tickets = new Map<string, ZipTicket>();
    const sweep = () => {
        for (const [token, ticket] of tickets) {
            if (ticket.expiresAt.getTime() <= now()) {
                tickets.delete(token);
            }
        }
    };
    return {
        issue(actor: ArtifactActor, selection: ZipTicket['selection']) {
            sweep();
            const token = randomBytes(24).toString('base64url');
            const expiresAt = new Date(now() + artifactZipLinkSeconds * 1000);
            tickets.set(token, { actor, expiresAt, selection });
            return { expiresAt, token };
        },
        read(token: string): ZipTicket | null {
            if (!zipTicketPattern.test(token)) {
                return null;
            }
            const ticket = tickets.get(token);
            if (!ticket || ticket.expiresAt.getTime() <= now()) {
                tickets.delete(token);
                return null;
            }
            return ticket;
        },
    };
}

export type ZipTickets = ReturnType<typeof createZipTickets>;

export const artifactZipTickets = createZipTickets();
