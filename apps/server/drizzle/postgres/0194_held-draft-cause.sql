ALTER TABLE "agent_message_drafts" ADD COLUMN "cause" jsonb;--> statement-breakpoint
ALTER TABLE "agent_message_drafts" ADD COLUMN "completes_reply" boolean DEFAULT false NOT NULL;