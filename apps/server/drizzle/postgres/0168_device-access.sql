DROP TABLE "computer_agent_access" CASCADE;--> statement-breakpoint
ALTER TABLE "computers" DROP CONSTRAINT "computers_agent_access_scope";--> statement-breakpoint
ALTER TABLE "computers" DROP COLUMN "agent_access_scope";--> statement-breakpoint
ALTER TABLE "computers" ADD COLUMN "agent_access_scope" text DEFAULT 'private' NOT NULL;--> statement-breakpoint
ALTER TABLE "computers" ADD CONSTRAINT "computers_agent_access_scope" CHECK ("computers"."agent_access_scope" in ('private', 'shared'));
