CREATE TABLE "rec_team_examiner" (
	"team_id" integer NOT NULL,
	"asisten_nim" text NOT NULL,
	"pos" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "rec_team_examiner_team_id_asisten_nim_pk" PRIMARY KEY("team_id","asisten_nim")
);
--> statement-breakpoint
CREATE TABLE "rec_team_sheet" (
	"team_id" integer NOT NULL,
	"grader_nim" text NOT NULL,
	"isi" jsonb NOT NULL,
	"form" jsonb,
	"sent_at" timestamp with time zone,
	"edited_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rec_team_sheet_team_id_grader_nim_pk" PRIMARY KEY("team_id","grader_nim")
);
--> statement-breakpoint
ALTER TABLE "rec_team" ADD COLUMN "deskripsi" jsonb;--> statement-breakpoint
ALTER TABLE "rec_team" ADD COLUMN "tanya" jsonb;--> statement-breakpoint
ALTER TABLE "rec_team" ADD COLUMN "sepakat" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "rec_team_member" ADD COLUMN "hadir" text;--> statement-breakpoint
ALTER TABLE "rec_tubes_state" ADD COLUMN "plot_locked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "rec_tubes_state" ADD COLUMN "plot_locked_by" text;--> statement-breakpoint
ALTER TABLE "rec_team_examiner" ADD CONSTRAINT "rec_team_examiner_team_id_rec_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."rec_team"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rec_team_examiner" ADD CONSTRAINT "rec_team_examiner_asisten_nim_asisten_nim_fk" FOREIGN KEY ("asisten_nim") REFERENCES "public"."asisten"("nim") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rec_team_sheet" ADD CONSTRAINT "rec_team_sheet_team_id_rec_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."rec_team"("id") ON DELETE cascade ON UPDATE no action;