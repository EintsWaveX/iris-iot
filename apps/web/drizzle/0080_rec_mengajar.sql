CREATE TABLE "rec_stage_sent" (
	"edition_id" integer NOT NULL,
	"stage" text NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_by" text NOT NULL,
	CONSTRAINT "rec_stage_sent_edition_id_stage_pk" PRIMARY KEY("edition_id","stage")
);
--> statement-breakpoint
ALTER TABLE "rec_sheet_shared" ADD COLUMN "sent_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "rec_sheet_shared" ADD COLUMN "sent_by" text;--> statement-breakpoint
ALTER TABLE "rec_slot_assignment" ADD COLUMN "varian" text;--> statement-breakpoint
ALTER TABLE "rec_stage_sent" ADD CONSTRAINT "rec_stage_sent_edition_id_rec_edition_id_fk" FOREIGN KEY ("edition_id") REFERENCES "public"."rec_edition"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- What v1 has of Mengajar: everybody of a panel examined every CaAs of its session, so that is their pair.
INSERT INTO "rec_pair" ("slot_id", "candidate_id", "asisten_nim", "pos")
SELECT a."slot_id", a."candidate_id", x."asisten_nim", x."pos"
FROM "rec_slot_assignment" a
JOIN "rec_slot_examiner" x ON x."slot_id" = a."slot_id" AND x."role" = 'penguji'
WHERE a."stage" = 'mengajar'
ON CONFLICT DO NOTHING;
--> statement-breakpoint
DELETE FROM "rec_slot_examiner" x USING "rec_pair" p, "rec_slot" s
WHERE x."role" = 'penguji' AND s."id" = x."slot_id" AND s."stage" = 'mengajar'
	AND p."slot_id" = x."slot_id" AND p."asisten_nim" = x."asisten_nim";
--> statement-breakpoint
-- A sheet somebody had sent is in; the rows of the examiners stay as they are.
INSERT INTO "rec_sheet_shared" ("candidate_id", "stage", "sent_at", "sent_by")
SELECT DISTINCT ON ("candidate_id") "candidate_id", "stage", "sent_at", "grader_nim"
FROM "rec_sheet" WHERE "stage" = 'mengajar' AND "sent_at" IS NOT NULL
ORDER BY "candidate_id", "sent_at" DESC
ON CONFLICT ("candidate_id", "stage") DO UPDATE SET "sent_at" = excluded."sent_at", "sent_by" = excluded."sent_by";
--> statement-breakpoint
-- Where the Cutting is locked, the recap went to it.
INSERT INTO "rec_stage_sent" ("edition_id", "stage", "sent_at", "sent_by")
SELECT DISTINCT ON (c."edition_id") c."edition_id", 'mengajar', r."locked_at", coalesce(r."locked_by", '')
FROM "rec_stage_result" r JOIN "rec_candidate" c ON c."id" = r."candidate_id"
WHERE r."stage" = 'mengajar' AND r."locked" AND r."locked_at" IS NOT NULL
ORDER BY c."edition_id", r."locked_at"
ON CONFLICT DO NOTHING;
