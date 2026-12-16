CREATE TABLE "studio_commons_saves" (
	"user_id" text NOT NULL,
	"term_id" text NOT NULL,
	CONSTRAINT "studio_commons_saves_user_id_term_id_pk" PRIMARY KEY("user_id","term_id")
);
--> statement-breakpoint
CREATE TABLE "studio_commons_terms" (
	"id" text PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"language" text NOT NULL,
	"en" text NOT NULL,
	"localized" text NOT NULL,
	"definition" text NOT NULL,
	"example" text DEFAULT '' NOT NULL,
	"subject" text NOT NULL,
	"grade" integer NOT NULL,
	"user_id" text NOT NULL,
	"user_name" text NOT NULL,
	"shared_at" timestamp with time zone DEFAULT now() NOT NULL,
	"verified_at" timestamp with time zone,
	CONSTRAINT "studio_commons_terms_key_unique" UNIQUE("key")
);
