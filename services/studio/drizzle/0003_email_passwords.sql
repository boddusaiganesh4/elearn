CREATE TABLE "studio_password_resets" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "studio_users" ADD COLUMN "email" text;--> statement-breakpoint
ALTER TABLE "studio_users" ADD COLUMN "password_hash" text;--> statement-breakpoint
ALTER TABLE "studio_users" ADD COLUMN "must_change_password" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX "studio_password_resets_user_idx" ON "studio_password_resets" USING btree ("user_id");--> statement-breakpoint
-- Accounts made before email sign-in get a placeholder address an admin can change; their passphrase still works.
UPDATE "studio_users" SET "email" = "id" || '@change-me.invalid' WHERE "email" IS NULL;--> statement-breakpoint
UPDATE "studio_users" SET "password_hash" = "passphrase_hash" WHERE "password_hash" IS NULL;--> statement-breakpoint
ALTER TABLE "studio_users" ADD CONSTRAINT "studio_users_email_unique" UNIQUE("email");