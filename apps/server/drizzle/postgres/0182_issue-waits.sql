CREATE TABLE "issue_waits" (
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decision_id" text,
	"issue_id" text NOT NULL,
	"next_check_at" timestamp with time zone NOT NULL,
	"owner_agent_id" text,
	"owner_task_id" text,
	"owner_user_id" text,
	"reason" text NOT NULL,
	"server_id" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "issue_waits_server_id_issue_id_pk" PRIMARY KEY("server_id","issue_id"),
	CONSTRAINT "issue_waits_owner_shape" CHECK (num_nonnulls("issue_waits"."owner_user_id", "issue_waits"."owner_agent_id", "issue_waits"."owner_task_id") = 1),
	CONSTRAINT "issue_waits_reason_length" CHECK (char_length("issue_waits"."reason") between 1 and 500)
);
--> statement-breakpoint
ALTER TABLE "issue_waits" ADD CONSTRAINT "issue_waits_issue_fk" FOREIGN KEY ("server_id","issue_id") REFERENCES "public"."issues"("server_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "issue_waits" ADD CONSTRAINT "issue_waits_decision_fk" FOREIGN KEY ("server_id","decision_id") REFERENCES "public"."decisions"("server_id","id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "issue_waits" ADD CONSTRAINT "issue_waits_owner_agent_fk" FOREIGN KEY ("server_id","owner_agent_id") REFERENCES "public"."agents"("server_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "issue_waits" ADD CONSTRAINT "issue_waits_owner_task_fk" FOREIGN KEY ("server_id","owner_task_id") REFERENCES "public"."tasks"("server_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "issue_waits" ADD CONSTRAINT "issue_waits_owner_user_fk" FOREIGN KEY ("server_id","owner_user_id") REFERENCES "public"."server_memberships"("server_id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "issue_waits_next_check_idx" ON "issue_waits" USING btree ("server_id","next_check_at");
