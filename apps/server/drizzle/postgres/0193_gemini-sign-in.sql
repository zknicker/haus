ALTER TABLE "model_connections" DROP CONSTRAINT "model_connections_auth_kind";--> statement-breakpoint
ALTER TABLE "model_connections" ADD CONSTRAINT "model_connections_auth_kind" CHECK (("model_connections"."provider" = 'claude' and "model_connections"."auth_kind" = 'setup-token')
                or ("model_connections"."provider" in ('chatgpt', 'xai') and "model_connections"."auth_kind" in ('oauth', 'api-key'))
                or ("model_connections"."provider" = 'gemini' and "model_connections"."auth_kind" in ('antigravity-login', 'api-key'))
                or ("model_connections"."provider" = 'openrouter' and "model_connections"."auth_kind" = 'api-key'));