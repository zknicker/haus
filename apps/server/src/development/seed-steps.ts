import type { AttachmentRoot } from '../attachments/attachment-root.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import type { ServerSummary } from '../servers/contracts.ts';
import { ensureDevelopmentArtifactMessage } from './seed-artifact-message.ts';
import { seedDevelopmentAutomationCauses } from './seed-automation-causes.ts';
import { seedDevelopmentBrowserSites } from './seed-browser-sites.ts';
import { seedDevelopmentChannels } from './seed-channels.ts';
import { ensureDevelopmentChatAttachment } from './seed-chat-attachment.ts';
import {
    developmentComputerDataRoot,
    ensureDevelopmentComputerAttachment,
} from './seed-computer-attachment.ts';
import { seedDevelopmentBacklog } from './seed-demo-backlog.ts';
import { seedDevelopmentForgePilot } from './seed-forge-pilot.ts';
import { seedDevelopmentInboxActivity } from './seed-inbox-activity.ts';
import { seedDevelopmentInboxShowcase } from './seed-inbox-showcase.ts';
import { seedDevelopmentProjectAppearance } from './seed-project-appearance.ts';
import { seedDevelopmentRepos } from './seed-repos.ts';
import { seedDevelopmentTaskShowcase } from './seed-task-showcase.ts';
import { seedDevelopmentUiGallery } from './seed-ui-gallery.ts';

export interface SeedDevelopmentServerOptions {
    attachmentRoot?: AttachmentRoot;
    computerDataRoot?: string;
    serverOrigin?: string;
}

export async function ensureDevelopmentSeedSteps(
    db: HausDatabase,
    server: ServerSummary,
    userId: string,
    options: SeedDevelopmentServerOptions
) {
    if (options.attachmentRoot) {
        await ensureDevelopmentChatAttachment(db, options.attachmentRoot, server.id);
    }
    await ensureDevelopmentArtifactMessage(db, {
        computerDataRoot: developmentComputerDataRoot(options),
        serverId: server.id,
    });
    await seedDevelopmentInboxActivity(db, { serverId: server.id, userId });
    await seedDevelopmentInboxShowcase(db, { serverId: server.id, userId });
    await seedDevelopmentUiGallery(db, { serverId: server.id, userId });
    await seedDevelopmentAutomationCauses(db, { serverId: server.id, userId });
    await seedDevelopmentChannels(db, { serverId: server.id, userId });
    await seedDevelopmentProjectAppearance(db, { serverId: server.id });
    await seedDevelopmentBacklog(db, { serverId: server.id, userId });
    await seedDevelopmentForgePilot(db, { serverId: server.id, userId });
    await seedDevelopmentRepos(db, { serverId: server.id });
    await seedDevelopmentBrowserSites(db, { serverId: server.id });
    await seedDevelopmentTaskShowcase(db, {
        ...(options.attachmentRoot ? { attachmentRoot: options.attachmentRoot } : {}),
        computerDataRoot: developmentComputerDataRoot(options),
        serverId: server.id,
        userId,
    });
    await ensureDevelopmentComputerAttachment(db, server, options);
}
