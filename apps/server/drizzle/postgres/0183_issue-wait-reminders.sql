ALTER TABLE "issue_waits" ADD COLUMN IF NOT EXISTS "dependency_issue_id" text;--> statement-breakpoint
ALTER TABLE "issue_waits" ADD COLUMN IF NOT EXISTS "reminder_id" text;--> statement-breakpoint
DO $$
BEGIN
	IF NOT EXISTS (
		SELECT 1 FROM pg_constraint WHERE conname = 'issue_waits_dependency_issue_fk'
	) THEN
		ALTER TABLE "issue_waits" ADD CONSTRAINT "issue_waits_dependency_issue_fk"
			FOREIGN KEY ("server_id","dependency_issue_id") REFERENCES "public"."issues"("server_id","id")
			ON DELETE set null ON UPDATE no action;
	END IF;
END $$;--> statement-breakpoint
DO $$
BEGIN
	IF NOT EXISTS (
		SELECT 1 FROM pg_constraint WHERE conname = 'issue_waits_reminder_fk'
	) THEN
		ALTER TABLE "issue_waits" ADD CONSTRAINT "issue_waits_reminder_fk"
			FOREIGN KEY ("server_id","reminder_id") REFERENCES "public"."reminders"("server_id","id")
			ON DELETE set null ON UPDATE no action;
	END IF;
END $$;
