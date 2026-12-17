ALTER TABLE "pull_request_readings" ADD COLUMN "merge_sha" text, ADD COLUMN "deployments" jsonb DEFAULT '{}'::jsonb NOT NULL;
