import { appProtocolHeaders } from '@haus/api';
import type { EffectRuntime } from '@haus/effect';
import type { AgentDelivery } from '../agent-delivery/delivery.ts';
import type { InvocationRouter } from '../agent-invocations/invocation-router.ts';
import type { ArtifactStorage } from '../artifacts/storage.ts';
import type { ArtifactThumbnails } from '../artifacts/thumbnails.ts';
import type { AttachmentRoot } from '../attachments/attachment-root.ts';
import type { AvatarImageService } from '../avatar-generation/service.ts';
import type { ComputerConnections } from '../computers/connections.ts';
import type { GithubApp } from '../github/github-app.ts';
import type { CloudflareAdmissions } from '../identity/cloudflare-access.ts';
import type { HausSessions } from '../identity/haus-sessions.ts';
import type { SessionConnections } from '../identity/session-connections.ts';
import type { ManagedSkillSeeder } from '../managed-skills/seeder.ts';
import type { MessageRouter } from '../message-routing/jev.ts';
import type { ModelConnectionRelay } from '../model-connections/model-connection-relay.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import type { RunnerLink } from '../runner/runner-link.ts';
import type { McpIconResolver } from '../server-mcp/icons.ts';
import type { McpOAuthRelay } from '../server-mcp/oauth-relay.ts';
import type { McpRuntime } from '../server-mcp/runtime.ts';
import type { ServerPostCommitWork } from '../server-post-commit-work.ts';
import type { TaskTitleWriter } from '../tasks/task-title-writer.ts';
import type { TriggerRateLimiter } from '../triggers/trigger-rate-limit.ts';
import { publicOrigin } from '../triggers/trigger-url.ts';
import type { SocketSession } from './socket-session.ts';

export interface HausContext {
    agentDelivery: AgentDelivery;
    appOrigin: string;
    appProtocol: { productVersion: string | null; protocolVersion: number | null };
    artifactStorage: ArtifactStorage | null;
    artifactStorageBytes: number;
    artifactThumbnails: ArtifactThumbnails | null;
    attachmentRoot: AttachmentRoot;
    avatarImageService: AvatarImageService;
    cloudflareAdmissions: CloudflareAdmissions;
    computerConnections: ComputerConnections;
    computerReleaseManifestUrl: string;
    developmentAuth: { identitySubject: string; userId: string } | null;
    githubApp: GithubApp | null;
    hausDb: HausDatabase;
    hausSessions: HausSessions;
    invocations: Pick<InvocationRouter, 'archiveSession' | 'fenceAgent' | 'stopDesktop'>;
    httpSessionConnection: HttpSessionConnection | null;
    managedSkills: ManagedSkillSeeder;
    mcpIconResolver: McpIconResolver;
    mcpOAuthRelay: McpOAuthRelay;
    mcpRuntime: McpRuntime;
    messageRouter?: MessageRouter;
    modelConnections: ModelConnectionRelay;
    postCommitWork: ServerPostCommitWork;
    runnerLink: RunnerLink;
    requestHost: string | null;
    requestOrigin: string;
    runtime: EffectRuntime<never>;
    sessionConnections: SessionConnections;
    sessionId: string | null;
    sessionToken: string | null;
    socketSession: SocketSession | null;
    taskTitles?: TaskTitleWriter;
    triggerRateLimiter: TriggerRateLimiter;
    userId: string | null;
}

export interface HausContextDependencies {
    agentDelivery: AgentDelivery;
    appOrigin: string;
    artifactStorage: ArtifactStorage | null;
    artifactStorageBytes: number;
    artifactThumbnails: ArtifactThumbnails | null;
    attachmentRoot: AttachmentRoot;
    avatarImageService: AvatarImageService;
    cloudflareAdmissions: CloudflareAdmissions;
    computerConnections: ComputerConnections;
    computerReleaseManifestUrl: string;
    developmentAuth: { identitySubject: string; userId: string } | null;
    githubApp: GithubApp | null;
    hausDb: HausDatabase;
    hausSessions: HausSessions;
    invocations: Pick<InvocationRouter, 'archiveSession' | 'fenceAgent' | 'stopDesktop'>;
    managedSkills: ManagedSkillSeeder;
    mcpIconResolver: McpIconResolver;
    mcpOAuthRelay: McpOAuthRelay;
    mcpRuntime: McpRuntime;
    messageRouter?: MessageRouter;
    modelConnections: ModelConnectionRelay;
    postCommitWork: ServerPostCommitWork;
    runnerLink: RunnerLink;
    runtime: EffectRuntime<never>;
    sessionConnections: SessionConnections;
    taskTitles?: TaskTitleWriter;
    triggerRateLimiter: TriggerRateLimiter;
}

interface ContextCarrier {
    info?: { connectionParams?: Record<string, string | undefined> | null } | null;
    req?: {
        headers?: Record<string, string | string[] | undefined>;
        protocol?: string;
    } | null;
    res?: { raw?: HttpRawResponse } | null;
}

interface HttpRawResponse {
    end(): void;
    off(event: 'close' | 'finish', listener: () => void): void;
    once(event: 'close' | 'finish', listener: () => void): void;
}

export function createHausContextFactory(dependencies: HausContextDependencies) {
    return (opts?: ContextCarrier) =>
        ({
            ...dependencies,
            appProtocol: readAppProtocol(opts),
            sessionToken: readHausSessionToken(opts),
            requestHost: readRequestHost(opts),
            requestOrigin: publicOrigin({
                headers: opts?.req?.headers,
                protocol: opts?.req?.protocol,
            }),
            socketSession: null,
            userId: null,
            httpSessionConnection: readHttpSessionConnection(opts),
            sessionId: null,
        }) satisfies HausContext;
}

function readAppProtocol(opts?: ContextCarrier) {
    const connection = opts?.info?.connectionParams;
    const headers = opts?.req?.headers;
    const productVersion =
        connection?.productVersion ?? readHeader(headers, appProtocolHeaders.productVersion);
    const rawProtocolVersion =
        connection?.appProtocolVersion ?? readHeader(headers, appProtocolHeaders.protocolVersion);
    const protocolVersion =
        typeof rawProtocolVersion === 'string' && /^\d+$/u.test(rawProtocolVersion)
            ? Number(rawProtocolVersion)
            : null;

    return {
        productVersion:
            typeof productVersion === 'string' && productVersion ? productVersion : null,
        protocolVersion,
    };
}

function readHeader(
    headers: Record<string, string | string[] | undefined> | undefined,
    name: string
) {
    const value = headers?.[name];
    return Array.isArray(value) ? value[0] : value;
}

function readHausSessionToken(opts?: ContextCarrier) {
    const fromConnection = opts?.info?.connectionParams?.sessionToken;

    if (typeof fromConnection === 'string' && fromConnection.length > 0) {
        return fromConnection;
    }

    const header = opts?.req?.headers?.authorization;
    const value = Array.isArray(header) ? header[0] : header;

    return typeof value === 'string' && value.startsWith('Bearer ') ? value.slice(7) : null;
}

export interface HttpSessionConnection {
    end(): void;
    onClose(listener: () => void): () => void;
}

function readHttpSessionConnection(opts?: ContextCarrier) {
    const raw = opts?.res && 'raw' in opts.res ? opts.res.raw : null;
    if (!raw) {
        return null;
    }
    return {
        end: () => raw.end(),
        onClose(listener) {
            raw.once('close', listener);
            raw.once('finish', listener);
            return () => {
                raw.off('close', listener);
                raw.off('finish', listener);
            };
        },
    } satisfies HttpSessionConnection | null;
}

function readRequestHost(opts?: ContextCarrier) {
    return readHeader(opts?.req?.headers, 'host') ?? null;
}
