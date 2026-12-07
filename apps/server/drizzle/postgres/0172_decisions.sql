CREATE TABLE "decisions" (
	"addressee_user_id" text NOT NULL,
	"answer_option_index" integer,
	"asker_agent_id" text NOT NULL,
	"chat_id" text NOT NULL,
	"closed_at" timestamp with time zone,
	"close_message_id" text,
	"close_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"due_at" timestamp with time zone,
	"evidence" text NOT NULL,
	"id" text PRIMARY KEY NOT NULL,
	"message_id" text NOT NULL,
	"options" text[] NOT NULL,
	"question" text NOT NULL,
	"recommended_index" integer NOT NULL,
	"server_id" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	CONSTRAINT "decisions_server_id_key" UNIQUE("server_id","id"),
	CONSTRAINT "decisions_message_key" UNIQUE("server_id","message_id"),
	CONSTRAINT "decisions_id_shape" CHECK ("decisions"."id" ~ '^dcs_[A-Za-z0-9_-]{16}$'),
	CONSTRAINT "decisions_status" CHECK ("decisions"."status" in ('open', 'answered', 'withdrawn', 'closed')),
	CONSTRAINT "decisions_close_reason" CHECK ("decisions"."close_reason" is null or "decisions"."close_reason" in ('addressee_left', 'asker_retired', 'source_closed')),
	CONSTRAINT "decisions_question_length" CHECK (char_length("decisions"."question") between 1 and 80),
	CONSTRAINT "decisions_evidence_length" CHECK (char_length("decisions"."evidence") between 1 and 280),
	CONSTRAINT "decisions_options_shape" CHECK (cardinality("decisions"."options") between 2 and 4
                and array_position("decisions"."options", null) is null),
	CONSTRAINT "decisions_recommended_index" CHECK ("decisions"."recommended_index" >= 0 and "decisions"."recommended_index" < cardinality("decisions"."options")),
	CONSTRAINT "decisions_answer_option_index" CHECK ("decisions"."answer_option_index" is null or (
                "decisions"."answer_option_index" >= 0
                and "decisions"."answer_option_index" < cardinality("decisions"."options")
            )),
	CONSTRAINT "decisions_close_shape" CHECK (("decisions"."closed_at" is null) = ("decisions"."status" = 'open')
                and ("decisions"."close_reason" is not null) = ("decisions"."status" = 'closed')
                and ("decisions"."close_message_id" is not null) = ("decisions"."status" = 'answered')
                and ("decisions"."answer_option_index" is null or "decisions"."status" = 'answered'))
);
--> statement-breakpoint
ALTER TABLE "chat_messages" DROP CONSTRAINT "chat_messages_body_kind";--> statement-breakpoint
ALTER TABLE "decisions" ADD CONSTRAINT "decisions_message_fk" FOREIGN KEY ("server_id","chat_id","message_id") REFERENCES "public"."chat_messages"("server_id","chat_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "decisions" ADD CONSTRAINT "decisions_close_message_fk" FOREIGN KEY ("server_id","chat_id","close_message_id") REFERENCES "public"."chat_messages"("server_id","chat_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "decisions" ADD CONSTRAINT "decisions_asker_agent_fk" FOREIGN KEY ("server_id","asker_agent_id") REFERENCES "public"."agents"("server_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "decisions" ADD CONSTRAINT "decisions_addressee_membership_fk" FOREIGN KEY ("server_id","addressee_user_id") REFERENCES "public"."server_memberships"("server_id","user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "decisions_addressee_open_idx" ON "decisions" USING btree ("server_id","addressee_user_id","created_at") WHERE "decisions"."status" = 'open';--> statement-breakpoint
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_body_kind" CHECK ("chat_messages"."body_kind" in ('text', 'agent-created', 'decision', 'decision-reply'));--> statement-breakpoint
ALTER TABLE "decisions" ALTER CONSTRAINT "decisions_close_message_fk" DEFERRABLE INITIALLY DEFERRED;--> statement-breakpoint
ALTER TABLE "decisions" ALTER CONSTRAINT "decisions_asker_agent_fk" DEFERRABLE INITIALLY DEFERRED;--> statement-breakpoint
ALTER TABLE "decisions" ALTER CONSTRAINT "decisions_addressee_membership_fk" DEFERRABLE INITIALLY DEFERRED;