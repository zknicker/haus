ALTER TABLE "issue_subscriptions" DROP CONSTRAINT "issue_subscriptions_issue_id_user_id_pk";--> statement-breakpoint
ALTER TABLE "issue_subscriptions" ALTER COLUMN "user_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "issue_subscriptions" ADD COLUMN "agent_id" text;--> statement-breakpoint
ALTER TABLE "issue_subscriptions" ADD CONSTRAINT "issue_subscriptions_agent_fk" FOREIGN KEY ("server_id","agent_id") REFERENCES "public"."agents"("server_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "issue_subscriptions" ADD CONSTRAINT "issue_subscriptions_subscriber_shape" CHECK (num_nonnulls("issue_subscriptions"."user_id", "issue_subscriptions"."agent_id") = 1);--> statement-breakpoint
CREATE UNIQUE INDEX "issue_subscriptions_user_key" ON "issue_subscriptions" USING btree ("issue_id","user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "issue_subscriptions_agent_key" ON "issue_subscriptions" USING btree ("issue_id","agent_id");--> statement-breakpoint
CREATE INDEX "issue_subscriptions_agent_idx" ON "issue_subscriptions" USING btree ("server_id","agent_id");
