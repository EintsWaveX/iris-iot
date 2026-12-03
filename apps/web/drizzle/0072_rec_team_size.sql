ALTER TABLE "rec_team" ADD COLUMN "size" integer;--> statement-breakpoint
ALTER TABLE "rec_team" ADD CONSTRAINT "rec_team_ukuran" CHECK ("rec_team"."size" is null or "rec_team"."size" between 1 and 8);--> statement-breakpoint
-- Tubes, 3 Dec 2026: the room is Ruangan P313 (Techmeet and the one-day Presentasi), and the Pengerjaan
-- is five plain days with no lab evening, so it loses its daily window, place and QR check-in.
UPDATE "rec_event" SET "place" = 'Ruangan P313'
WHERE "edition_id" = (SELECT "id" FROM "rec_edition" WHERE "year" = 2026)
  AND "title" IN ('Techmeet Tubes', 'Presentasi Tubes');--> statement-breakpoint
UPDATE "rec_event" SET "day_start" = NULL, "day_end" = NULL, "place" = NULL, "gates" = '[]'::jsonb
WHERE "edition_id" = (SELECT "id" FROM "rec_edition" WHERE "year" = 2026)
  AND "title" = 'Pengerjaan Tubes';
