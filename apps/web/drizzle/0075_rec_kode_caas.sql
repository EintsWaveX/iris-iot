ALTER TABLE "rec_candidate" ADD COLUMN "kode" text;--> statement-breakpoint
CREATE UNIQUE INDEX "rec_candidate_kode" ON "rec_candidate" USING btree ("edition_id","kode");