CREATE TABLE "browser_routes" (
	"agent_id" text PRIMARY KEY NOT NULL,
	"server_id" text NOT NULL,
	"computer_id" text NOT NULL,
	"domains" text[] NOT NULL,
	CONSTRAINT "browser_routes_domains" CHECK (cardinality("browser_routes"."domains") between 1 and 100)
);
--> statement-breakpoint
ALTER TABLE "agent_invocations" DROP CONSTRAINT "agent_invocations_sent_shape";--> statement-breakpoint
ALTER TABLE "agent_invocations" ADD COLUMN "app_browser_id" text;--> statement-breakpoint
ALTER TABLE "browser_routes" ADD CONSTRAINT "browser_routes_agent_fk" FOREIGN KEY ("server_id","agent_id") REFERENCES "public"."agents"("server_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_invocations" ADD CONSTRAINT "agent_invocations_browser_shape" CHECK ("agent_invocations"."app_browser_id" is null or ("agent_invocations"."operation_kind" = 'browser' and "agent_invocations"."computer_id" is null));--> statement-breakpoint
ALTER TABLE "agent_invocations" ADD CONSTRAINT "agent_invocations_sent_shape" CHECK ("agent_invocations"."computer_id" is not null or "agent_invocations"."app_browser_id" is not null or "agent_invocations"."outcome" = 'offline' or coalesce("agent_invocations"."refusal", '') = 'not-found');