CREATE TABLE "studio_api_tokens" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"id" text NOT NULL,
	"user_id" text NOT NULL,
	"label" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone,
	CONSTRAINT "studio_api_tokens_id_unique" UNIQUE("id")
);
--> statement-breakpoint
CREATE TABLE "studio_audit" (
	"id" text PRIMARY KEY NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" text NOT NULL,
	"user_name" text NOT NULL,
	"action" text NOT NULL,
	"class_code" text,
	"chapter_id" text,
	"detail" jsonb DEFAULT '{}'::jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "studio_challenges" (
	"id" text PRIMARY KEY NOT NULL,
	"challenge" text NOT NULL,
	"user_id" text,
	"purpose" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "studio_class_members" (
	"class_code" text NOT NULL,
	"user_id" text NOT NULL,
	"role" text NOT NULL,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "studio_class_members_class_code_user_id_pk" PRIMARY KEY("class_code","user_id")
);
--> statement-breakpoint
CREATE TABLE "studio_credentials" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"public_key" text NOT NULL,
	"counter" bigint DEFAULT 0 NOT NULL,
	"transports" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"label" text NOT NULL,
	"backed_up" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "studio_invites" (
	"code_hash" text PRIMARY KEY NOT NULL,
	"id" text NOT NULL,
	"role" text NOT NULL,
	"class_code" text,
	"class_role" text,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_by" text,
	"used_at" timestamp with time zone,
	CONSTRAINT "studio_invites_id_unique" UNIQUE("id")
);
--> statement-breakpoint
CREATE TABLE "studio_sessions" (
	"id_hash" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "studio_users" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"name_key" text NOT NULL,
	"role" text NOT NULL,
	"passphrase_hash" text,
	"disabled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "studio_users_name_key_unique" UNIQUE("name_key")
);
--> statement-breakpoint
ALTER TABLE "studio_chapters" ADD COLUMN "approval" jsonb;--> statement-breakpoint
ALTER TABLE "studio_locks" ADD COLUMN "user_id" text;--> statement-breakpoint
ALTER TABLE "studio_locks" ADD COLUMN "user_name" text;--> statement-breakpoint
CREATE INDEX "studio_audit_class_idx" ON "studio_audit" USING btree ("class_code","at");--> statement-breakpoint
CREATE INDEX "studio_audit_at_idx" ON "studio_audit" USING btree ("at");--> statement-breakpoint
CREATE INDEX "studio_class_members_user_idx" ON "studio_class_members" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "studio_credentials_user_idx" ON "studio_credentials" USING btree ("user_id");