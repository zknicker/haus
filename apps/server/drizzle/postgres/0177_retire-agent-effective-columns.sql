-- Their writers are gone: nothing reports background subagent capacity or the Haus Agent install state per Agent any more.
ALTER TABLE "agents" DROP CONSTRAINT "agents_haus_agent_status";--> statement-breakpoint
ALTER TABLE "agents" DROP COLUMN "effective_background_subagents";--> statement-breakpoint
ALTER TABLE "agents" DROP COLUMN "effective_haus_agent_applied_at";--> statement-breakpoint
ALTER TABLE "agents" DROP COLUMN "effective_haus_agent_status";--> statement-breakpoint
ALTER TABLE "agents" DROP COLUMN "effective_haus_agent_version";