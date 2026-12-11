DROP TABLE "studio_api_tokens" CASCADE;--> statement-breakpoint
DROP TABLE "studio_challenges" CASCADE;--> statement-breakpoint
DROP TABLE "studio_credentials" CASCADE;--> statement-breakpoint
DROP TABLE "studio_invites" CASCADE;--> statement-breakpoint
ALTER TABLE "studio_users" DROP CONSTRAINT "studio_users_name_key_unique";--> statement-breakpoint
ALTER TABLE "studio_users" ALTER COLUMN "email" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "studio_users" DROP COLUMN "name_key";--> statement-breakpoint
ALTER TABLE "studio_users" DROP COLUMN "passphrase_hash";