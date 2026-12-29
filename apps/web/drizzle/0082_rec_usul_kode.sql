ALTER TABLE "rec_acceptance" ADD COLUMN "usul_kode" text;--> statement-breakpoint
ALTER TABLE "rec_acceptance" ADD COLUMN "usul_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "rec_acceptance" ADD COLUMN "usul_ditolak" boolean DEFAULT false NOT NULL;