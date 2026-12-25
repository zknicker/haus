ALTER TABLE "issues" ADD COLUMN "origin_chat_id" text;--> statement-breakpoint
ALTER TABLE "issues" ADD COLUMN "origin_message_id" text;--> statement-breakpoint
ALTER TABLE "issues" ADD CONSTRAINT "issues_origin_fk" FOREIGN KEY ("server_id","origin_chat_id","origin_message_id") REFERENCES "public"."chat_messages"("server_id","chat_id","id") ON DELETE set null (origin_chat_id, origin_message_id) ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "issues_origin_idx" ON "issues" USING btree ("server_id","origin_chat_id","origin_message_id") WHERE "issues"."origin_chat_id" is not null;--> statement-breakpoint
ALTER TABLE "issues" ADD CONSTRAINT "issues_origin_shape" CHECK (("issues"."origin_chat_id" is null) = ("issues"."origin_message_id" is null));
