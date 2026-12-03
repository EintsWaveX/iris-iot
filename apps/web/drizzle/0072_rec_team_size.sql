ALTER TABLE "rec_team" ADD COLUMN "size" integer;--> statement-breakpoint
ALTER TABLE "rec_team" ADD CONSTRAINT "rec_team_ukuran" CHECK ("rec_team"."size" is null or "rec_team"."size" between 1 and 8);
