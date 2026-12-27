-- A channel is a group chat with members. A Project is where Tasks and Issues live, and has no chat.
-- Each Project keeps its id and takes its name and look from the channel it used to be. That channel
-- keeps its id and history, with the people still in it and the Captains homed there as members.
-- `projects.chat_id` is renamed, so every foreign key onto it still holds.
-- SET CONSTRAINTS ALL IMMEDIATE settles the checks the UPDATE queued, so an older database can take
-- every migration in one transaction.
ALTER TABLE "projects" DROP CONSTRAINT "projects_chat_fk";--> statement-breakpoint
ALTER TABLE "projects" DROP CONSTRAINT "projects_chat_kind";--> statement-breakpoint
ALTER TABLE "projects" DROP CONSTRAINT "projects_chat_not_all";--> statement-breakpoint
ALTER TABLE "projects" DROP COLUMN "chat_is_all";--> statement-breakpoint
ALTER TABLE "projects" DROP COLUMN "chat_kind";--> statement-breakpoint
ALTER TABLE "projects" RENAME COLUMN "chat_id" TO "id";--> statement-breakpoint
ALTER TABLE "projects" RENAME CONSTRAINT "projects_server_id_chat_id_key" TO "projects_server_id_key";--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "archived_by_user_id" text;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "color" text;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "deleted_by_user_id" text;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "icon" text;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "name" text;--> statement-breakpoint
UPDATE "projects" SET
    "archived_at" = "channel"."archived_at",
    "archived_by_user_id" = "channel"."archived_by_user_id",
    "color" = "channel"."color",
    "deleted_at" = "channel"."deleted_at",
    "deleted_by_user_id" = "channel"."deleted_by_user_id",
    "description" = "channel"."description",
    "icon" = "channel"."icon",
    "name" = "channel"."name"
FROM "chats" "channel"
WHERE "channel"."server_id" = "projects"."server_id" AND "channel"."id" = "projects"."id";--> statement-breakpoint
SET CONSTRAINTS ALL IMMEDIATE;--> statement-breakpoint
SET CONSTRAINTS ALL DEFERRED;--> statement-breakpoint
ALTER TABLE "projects" ALTER COLUMN "name" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_server_id_servers_id_fk" FOREIGN KEY ("server_id") REFERENCES "public"."servers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "projects_server_name_key" ON "projects" USING btree ("server_id",lower("name"));--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_archive_shape" CHECK (("projects"."archived_at" is null) = ("projects"."archived_by_user_id" is null));--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_delete_shape" CHECK (("projects"."deleted_at" is null) = ("projects"."deleted_by_user_id" is null));--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_description_length" CHECK ("projects"."description" is null or char_length("projects"."description") between 1 and 500);--> statement-breakpoint
CREATE TABLE "channel_members" (
	"agent_id" text,
	"chat_id" text NOT NULL,
	"chat_kind" text DEFAULT 'channel' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"server_id" text NOT NULL,
	"user_id" text,
	CONSTRAINT "channel_members_kind" CHECK ("channel_members"."chat_kind" = 'channel'),
	CONSTRAINT "channel_members_shape" CHECK (num_nonnulls("channel_members"."user_id", "channel_members"."agent_id") = 1)
);--> statement-breakpoint
INSERT INTO "channel_members" ("server_id", "chat_id", "user_id", "created_at")
SELECT "participant"."server_id", "participant"."chat_id", "participant"."user_id", "participant"."created_at"
FROM "channel_participants" "participant"
JOIN "server_memberships" "membership" ON "membership"."server_id" = "participant"."server_id"
    AND "membership"."user_id" = "participant"."user_id"
WHERE "membership"."revoked_at" IS NULL;--> statement-breakpoint
INSERT INTO "channel_members" ("server_id", "chat_id", "agent_id")
SELECT "channel"."server_id", "channel"."id", "agent"."id"
FROM "chats" "channel"
JOIN "agents" "agent" ON "agent"."server_id" = "channel"."server_id"
    AND ("channel"."is_all" OR "agent"."home_project_id" = "channel"."id")
WHERE "channel"."kind" = 'channel'
    AND "agent"."kind" = 'captain'
    AND "agent"."retired_at" IS NULL;--> statement-breakpoint
ALTER TABLE "channel_members" ADD CONSTRAINT "channel_members_chat_fk" FOREIGN KEY ("server_id","chat_id","chat_kind") REFERENCES "public"."chats"("server_id","id","kind") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "channel_members" ADD CONSTRAINT "channel_members_membership_fk" FOREIGN KEY ("server_id","user_id") REFERENCES "public"."server_memberships"("server_id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "channel_members" ADD CONSTRAINT "channel_members_agent_fk" FOREIGN KEY ("server_id","agent_id") REFERENCES "public"."agents"("server_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "channel_members_user_key" ON "channel_members" USING btree ("server_id","chat_id","user_id") WHERE "channel_members"."user_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "channel_members_agent_key" ON "channel_members" USING btree ("server_id","chat_id","agent_id") WHERE "channel_members"."agent_id" is not null;--> statement-breakpoint
CREATE INDEX "channel_members_user_idx" ON "channel_members" USING btree ("server_id","user_id");--> statement-breakpoint
CREATE INDEX "channel_members_agent_idx" ON "channel_members" USING btree ("server_id","agent_id");--> statement-breakpoint
DROP TABLE "channel_participants";--> statement-breakpoint
ALTER TABLE "tasks" DROP CONSTRAINT "tasks_chat_project_fk";--> statement-breakpoint
ALTER TABLE "chats" DROP CONSTRAINT "chats_parent_fk";--> statement-breakpoint
ALTER TABLE "chats" DROP CONSTRAINT "chats_server_id_parent_key";--> statement-breakpoint
ALTER TABLE "chats" DROP CONSTRAINT "chats_server_id_kind_is_all_key";--> statement-breakpoint
ALTER TABLE "chats" DROP CONSTRAINT "chats_description_length";--> statement-breakpoint
ALTER TABLE "chats" DROP CONSTRAINT "chats_archive_shape";--> statement-breakpoint
ALTER TABLE "chats" DROP CONSTRAINT "chats_shape";--> statement-breakpoint
DROP INDEX "chats_server_all_key";--> statement-breakpoint
DROP INDEX "chats_server_channel_name_key";--> statement-breakpoint
ALTER TABLE "chats" DROP COLUMN "color";--> statement-breakpoint
ALTER TABLE "chats" DROP COLUMN "description";--> statement-breakpoint
ALTER TABLE "chats" DROP COLUMN "icon";--> statement-breakpoint
ALTER TABLE "chats" DROP COLUMN "is_all";--> statement-breakpoint
ALTER TABLE "chats" DROP COLUMN "parent_chat_id";--> statement-breakpoint
ALTER TABLE "chats" DROP COLUMN "parent_chat_kind";--> statement-breakpoint
ALTER TABLE "chats" ADD COLUMN "archived_by_agent_id" text;--> statement-breakpoint
ALTER TABLE "chats" ADD CONSTRAINT "chats_archive_shape" CHECK (num_nonnulls("chats"."archived_by_user_id", "chats"."archived_by_agent_id") = num_nonnulls("chats"."archived_at"));--> statement-breakpoint
ALTER TABLE "chats" ADD CONSTRAINT "chats_shape" CHECK ((
                (
                    "chats"."kind" = 'channel'
                    and "chats"."name" is not null
                    and "chats"."captain_agent_id" is null
                    and "chats"."dm_member_one_stint" is null
                    and "chats"."dm_member_one_user_id" is null
                    and "chats"."dm_member_two_stint" is null
                    and "chats"."dm_member_two_user_id" is null
                )
                or (
                    "chats"."kind" = 'dm'
                    and "chats"."name" is null
                    and "chats"."dm_member_one_stint" is not null
                    and "chats"."dm_member_one_user_id" is not null
                    and "chats"."captain_agent_id" is null
                    and "chats"."dm_member_two_stint" is not null
                    and "chats"."dm_member_two_user_id" is not null
                    and "chats"."dm_member_one_user_id" collate "C" < "chats"."dm_member_two_user_id" collate "C"
                )
                or (
                    "chats"."kind" = 'task'
                    and "chats"."name" is null
                    and "chats"."captain_agent_id" is null
                    and "chats"."dm_member_one_stint" is null
                    and "chats"."dm_member_one_user_id" is null
                    and "chats"."dm_member_two_stint" is null
                    and "chats"."dm_member_two_user_id" is null
                )
                or (
                    "chats"."kind" = 'captain'
                    and "chats"."name" is null
                    and "chats"."captain_agent_id" is not null
                    and "chats"."dm_member_one_stint" is null
                    and "chats"."dm_member_one_user_id" is null
                    and "chats"."dm_member_two_stint" is null
                    and "chats"."dm_member_two_user_id" is null
                )
            ));--> statement-breakpoint
CREATE UNIQUE INDEX "chats_server_channel_name_key" ON "chats" USING btree ("server_id",lower("name")) WHERE "chats"."kind" = 'channel';--> statement-breakpoint
ALTER TABLE "message_causes" DROP CONSTRAINT "message_causes_kind";--> statement-breakpoint
ALTER TABLE "message_causes" DROP CONSTRAINT "message_causes_shape";--> statement-breakpoint
ALTER TABLE "message_causes" ALTER COLUMN "fired_at" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "message_causes" ALTER COLUMN "owner_agent_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "message_causes" ALTER COLUMN "summary" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "message_causes" ALTER COLUMN "title" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "message_causes" ADD COLUMN "asked_chat_id" text;--> statement-breakpoint
ALTER TABLE "message_causes" ADD COLUMN "asked_message_id" text;--> statement-breakpoint
ALTER TABLE "message_causes" ADD CONSTRAINT "message_causes_asked_message_fk" FOREIGN KEY ("server_id","asked_chat_id","asked_message_id") REFERENCES "public"."chat_messages"("server_id","chat_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message_causes" ADD CONSTRAINT "message_causes_kind" CHECK ("message_causes"."kind" in ('message', 'reminder_fire', 'trigger_fire'));--> statement-breakpoint
ALTER TABLE "message_causes" ADD CONSTRAINT "message_causes_shape" CHECK (case "message_causes"."kind"
                when 'message' then
                    num_nonnulls("message_causes"."asked_chat_id", "message_causes"."asked_message_id") = 2
                    and num_nonnulls(
                        "message_causes"."trigger_id", "message_causes"."trigger_fire_id", "message_causes"."reminder_id",
                        "message_causes"."reminder_fire_id", "message_causes"."anchor_chat_id", "message_causes"."description",
                        "message_causes"."fired_at", "message_causes"."owner_agent_id", "message_causes"."summary", "message_causes"."title"
                    ) = 0
                else
                    num_nonnulls("message_causes"."asked_chat_id", "message_causes"."asked_message_id") = 0
                    and num_nonnulls(
                        "message_causes"."fired_at", "message_causes"."owner_agent_id", "message_causes"."summary", "message_causes"."title"
                    ) = 4
                    and num_nonnulls("message_causes"."trigger_id", "message_causes"."trigger_fire_id")
                        = case when "message_causes"."kind" = 'trigger_fire' then 2 else 0 end
                    and num_nonnulls("message_causes"."reminder_id", "message_causes"."reminder_fire_id")
                        = case when "message_causes"."kind" = 'reminder_fire' then 2 else 0 end
            end);--> statement-breakpoint
CREATE INDEX "message_causes_asked_message_idx" ON "message_causes" USING btree ("server_id","asked_message_id") WHERE "message_causes"."asked_message_id" is not null;--> statement-breakpoint
-- This trigger filled in reminder and trigger facts for a Server from before 0033. It refuses the new
-- `message` kind, and the shape check above already refuses a fire without its facts.
DROP TRIGGER "message_cause_rollback_snapshot" ON "message_causes";--> statement-breakpoint
DROP FUNCTION "message_cause_rollback_snapshot"();--> statement-breakpoint
-- An idle Issue pickup no longer names a channel. The Server reads stored ones strictly.
UPDATE "agent_inbox" SET "content" = jsonb_set("content"::jsonb, '{pickup}', 'true')::text
WHERE "source" = 'issue_assignment' AND "dedupe_key" LIKE 'forge-pickup:%';
