CREATE TABLE "project_mcp_connection_grants" (
	"connection_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"project_id" text NOT NULL,
	"server_id" text NOT NULL,
	CONSTRAINT "project_mcp_connection_grants_server_id_project_id_connection_id_pk" PRIMARY KEY("server_id","project_id","connection_id")
);
--> statement-breakpoint
DROP TABLE "agent_mcp_connection_grants" CASCADE;--> statement-breakpoint
ALTER TABLE "project_mcp_connection_grants" ADD CONSTRAINT "project_mcp_connection_grants_project_fk" FOREIGN KEY ("server_id","project_id") REFERENCES "public"."projects"("server_id","chat_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_mcp_connection_grants" ADD CONSTRAINT "project_mcp_connection_grants_connection_fk" FOREIGN KEY ("server_id","connection_id") REFERENCES "public"."mcp_connections"("server_id","id") ON DELETE cascade ON UPDATE no action;