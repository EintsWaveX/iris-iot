CREATE TABLE "rec_pair" (
	"slot_id" integer NOT NULL,
	"candidate_id" integer NOT NULL,
	"asisten_nim" text NOT NULL,
	"pos" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "rec_pair_slot_id_candidate_id_asisten_nim_pk" PRIMARY KEY("slot_id","candidate_id","asisten_nim")
);
--> statement-breakpoint
ALTER TABLE "rec_sheet_shared" ADD COLUMN "form" jsonb;--> statement-breakpoint
ALTER TABLE "rec_pair" ADD CONSTRAINT "rec_pair_slot_id_rec_slot_id_fk" FOREIGN KEY ("slot_id") REFERENCES "public"."rec_slot"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rec_pair" ADD CONSTRAINT "rec_pair_candidate_id_rec_candidate_id_fk" FOREIGN KEY ("candidate_id") REFERENCES "public"."rec_candidate"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rec_pair" ADD CONSTRAINT "rec_pair_asisten_nim_asisten_nim_fk" FOREIGN KEY ("asisten_nim") REFERENCES "public"."asisten"("nim") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- Today's pairs, by the rule used until now: the slot's list of examiners cut from the front, `crew_sizes` strong
-- where a shift set its own, else as many as the template says. Teaching and Presentasi have no pairs.
INSERT INTO "rec_pair" ("slot_id", "candidate_id", "asisten_nim", "pos")
WITH "duduk" AS (
  SELECT a."slot_id", a."candidate_id", s."crew_sizes", e."status" = 'latihan' AS "latihan",
    (row_number() OVER (PARTITION BY a."slot_id" ORDER BY a."id") - 1)::int AS "i"
  FROM "rec_slot_assignment" a
  JOIN "rec_slot" s ON s."id" = a."slot_id"
  JOIN "rec_edition" e ON e."id" = s."edition_id"
  WHERE s."stage" = 'wawancara' AND a."stage" = 'wawancara'
), "banyak" AS (
  SELECT d.*, coalesce((d."crew_sizes" ->> d."i")::int,
    (SELECT (p."nilai" ->> 'per')::int FROM "pengaturan" p
      WHERE p."kunci" = 'rec_cfg_wawancara' OR (d."latihan" AND p."kunci" = 'rec_cfg_wawancara.latihan')
      ORDER BY length(p."kunci") DESC LIMIT 1), 2) AS "n"
  FROM "duduk" d
), "batas" AS (
  SELECT b.*, sum(b."n") OVER (PARTITION BY b."slot_id" ORDER BY b."i") AS "sampai" FROM "banyak" b
), "urut" AS (
  SELECT "slot_id", "asisten_nim", row_number() OVER (PARTITION BY "slot_id" ORDER BY "pos", "asisten_nim") AS "k"
  FROM "rec_slot_examiner" WHERE "role" = 'penguji'
)
SELECT b."slot_id", b."candidate_id", u."asisten_nim", (u."k" - (b."sampai" - b."n") - 1)::int
FROM "batas" b
JOIN "urut" u ON u."slot_id" = b."slot_id" AND u."k" > b."sampai" - b."n" AND u."k" <= b."sampai";--> statement-breakpoint
DELETE FROM "rec_slot_examiner" x USING "rec_pair" p
WHERE x."role" = 'penguji' AND p."slot_id" = x."slot_id" AND p."asisten_nim" = x."asisten_nim";
