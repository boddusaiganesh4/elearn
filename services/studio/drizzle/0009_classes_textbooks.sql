CREATE TABLE "studio_downloads" (
	"class_code" text NOT NULL,
	"chapter_id" text NOT NULL,
	"user_id" text NOT NULL,
	"version" integer NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "studio_downloads_class_code_chapter_id_user_id_pk" PRIMARY KEY("class_code","chapter_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "studio_textbooks" (
	"class_code" text NOT NULL,
	"id" text NOT NULL,
	"title" text NOT NULL,
	"chapters" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "studio_textbooks_class_code_id_pk" PRIMARY KEY("class_code","id")
);
--> statement-breakpoint
ALTER TABLE "studio_chapters" ADD COLUMN "textbook_id" text;--> statement-breakpoint
ALTER TABLE "studio_chapters" ADD COLUMN "textbook_number" integer;--> statement-breakpoint
ALTER TABLE "studio_chapters" ADD COLUMN "linked_from" text;--> statement-breakpoint
ALTER TABLE "studio_classes" ADD COLUMN "section" text;