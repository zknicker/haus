CREATE TABLE "task_start_drafts" (
	"agent_id" text NOT NULL,
	"brief" text NOT NULL,
	"chat_id" text NOT NULL,
	"issue" text,
	"machine" text,
	"model" text,
	"origin_message_id" text,
	"repo" text,
	"repo_ref" text,
	"request_id" text NOT NULL,
	"saved_at" timestamp with time zone DEFAULT now() NOT NULL,
	"server_id" text NOT NULL,
	"session_generation" integer NOT NULL,
	"title" text,
	CONSTRAINT "task_start_drafts_server_id_agent_id_session_generation_chat_id_pk" PRIMARY KEY("server_id","agent_id","session_generation","chat_id"),
	CONSTRAINT "task_start_drafts_shape" CHECK ("task_start_drafts"."session_generation" > 0 and ("task_start_drafts"."repo_ref" is null or "task_start_drafts"."repo" is not null))
);
--> statement-breakpoint
ALTER TABLE "task_start_drafts" ADD CONSTRAINT "task_start_drafts_agent_fk" FOREIGN KEY ("server_id","agent_id") REFERENCES "public"."agents"("server_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_start_drafts" ADD CONSTRAINT "task_start_drafts_chat_fk" FOREIGN KEY ("server_id","chat_id") REFERENCES "public"."chats"("server_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_start_drafts" ADD CONSTRAINT "task_start_drafts_origin_fk" FOREIGN KEY ("server_id","chat_id","origin_message_id") REFERENCES "public"."chat_messages"("server_id","chat_id","id") ON DELETE cascade ON UPDATE no action;