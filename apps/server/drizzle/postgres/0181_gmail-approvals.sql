CREATE TABLE "google_approvals" (
	"binding" text PRIMARY KEY NOT NULL,
	"connection_id" text NOT NULL,
	"decision_id" text NOT NULL,
	"request_state" text,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "google_approvals_decision_id_unique" UNIQUE("decision_id")
);
--> statement-breakpoint
ALTER TABLE "mcp_connections" DROP CONSTRAINT "mcp_connections_preset";--> statement-breakpoint
ALTER TABLE "google_approvals" ADD CONSTRAINT "google_approvals_connection_id_mcp_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."mcp_connections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "google_approvals" ADD CONSTRAINT "google_approvals_decision_id_decisions_id_fk" FOREIGN KEY ("decision_id") REFERENCES "public"."decisions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mcp_connections" ADD CONSTRAINT "mcp_connections_preset" CHECK ("mcp_connections"."preset" is null or "mcp_connections"."preset" in ('github', 'gmail', 'google-calendar', 'merchbase', 'merchbase-atlas', 'merchbase-fulfillment', 'rankwrangler', 'x', 'coingecko', 'skool', 'cloudflare', 'handmade', 'tmterminal', 'factory', 'kittl'));