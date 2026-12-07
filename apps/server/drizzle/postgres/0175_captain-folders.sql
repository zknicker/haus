CREATE TABLE "captain_folder_agents" (
	"agent_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"folder_id" text NOT NULL,
	"server_id" text NOT NULL,
	"user_id" text NOT NULL,
	CONSTRAINT "captain_folder_agents_server_id_user_id_agent_id_pk" PRIMARY KEY("server_id","user_id","agent_id")
);
--> statement-breakpoint
CREATE TABLE "captain_folders" (
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"position" integer NOT NULL,
	"server_id" text NOT NULL,
	"user_id" text NOT NULL,
	CONSTRAINT "captain_folders_owner_id_unique" UNIQUE("server_id","user_id","id")
);
--> statement-breakpoint
ALTER TABLE "captain_folder_agents" ADD CONSTRAINT "captain_folder_agents_folder_fk" FOREIGN KEY ("server_id","user_id","folder_id") REFERENCES "public"."captain_folders"("server_id","user_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "captain_folder_agents" ADD CONSTRAINT "captain_folder_agents_agent_fk" FOREIGN KEY ("server_id","agent_id") REFERENCES "public"."agents"("server_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "captain_folders" ADD CONSTRAINT "captain_folders_membership_fk" FOREIGN KEY ("server_id","user_id") REFERENCES "public"."server_memberships"("server_id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "captain_folders_owner_idx" ON "captain_folders" USING btree ("server_id","user_id","position");