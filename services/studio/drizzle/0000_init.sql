CREATE TABLE "studio_chapters" (
	"class_code" text NOT NULL,
	"chapter_id" text NOT NULL,
	"title" text NOT NULL,
	"status" text DEFAULT 'created' NOT NULL,
	"source_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"draft_revision" integer DEFAULT 0 NOT NULL,
	"published_version" integer,
	"license" jsonb NOT NULL,
	"job" jsonb,
	"error" jsonb,
	"nonce" integer DEFAULT 0 NOT NULL,
	"build_version" integer,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "studio_chapters_class_code_chapter_id_pk" PRIMARY KEY("class_code","chapter_id")
);
--> statement-breakpoint
CREATE TABLE "studio_classes" (
	"class_code" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"subject" text NOT NULL,
	"grade" integer NOT NULL,
	"language" text NOT NULL,
	"teacher_name" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "studio_drafts" (
	"class_code" text NOT NULL,
	"chapter_id" text NOT NULL,
	"revision" integer NOT NULL,
	"body" jsonb NOT NULL,
	"saved_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "studio_drafts_class_code_chapter_id_revision_pk" PRIMARY KEY("class_code","chapter_id","revision")
);
--> statement-breakpoint
CREATE TABLE "studio_events" (
	"event_id" text PRIMARY KEY NOT NULL,
	"class_code" text NOT NULL,
	"learner_id" text NOT NULL,
	"type" text NOT NULL,
	"chapter_id" text NOT NULL,
	"chapter_version" integer NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"payload" jsonb NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "studio_locks" (
	"class_code" text NOT NULL,
	"chapter_id" text NOT NULL,
	"holder" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "studio_locks_class_code_chapter_id_pk" PRIMARY KEY("class_code","chapter_id")
);
--> statement-breakpoint
CREATE TABLE "studio_replies" (
	"event_id" text PRIMARY KEY NOT NULL,
	"class_code" text NOT NULL,
	"text" text NOT NULL,
	"replied_at" timestamp with time zone DEFAULT now() NOT NULL,
	"seen" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE INDEX "studio_events_class_idx" ON "studio_events" USING btree ("class_code","type");--> statement-breakpoint
CREATE INDEX "studio_events_learner_idx" ON "studio_events" USING btree ("class_code","learner_id");