CREATE TABLE "agent_unpins" (
	"agent_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"server_id" text NOT NULL,
	"user_id" text NOT NULL,
	CONSTRAINT "agent_unpins_server_id_user_id_agent_id_pk" PRIMARY KEY("server_id","user_id","agent_id")
);
--> statement-breakpoint
ALTER TABLE "agent_unpins" ADD CONSTRAINT "agent_unpins_agent_fk" FOREIGN KEY ("server_id","agent_id") REFERENCES "public"."agents"("server_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_unpins" ADD CONSTRAINT "agent_unpins_membership_fk" FOREIGN KEY ("server_id","user_id") REFERENCES "public"."server_memberships"("server_id","user_id") ON DELETE cascade ON UPDATE no action;