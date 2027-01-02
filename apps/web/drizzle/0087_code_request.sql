CREATE TABLE "code_request" (
	"nim" text PRIMARY KEY NOT NULL,
	"wanted" text NOT NULL,
	"asked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reason" text,
	"decided_at" timestamp with time zone,
	"decided_by" text
);
--> statement-breakpoint
ALTER TABLE "rec_acceptance" ADD COLUMN "usul_alasan" text;--> statement-breakpoint
ALTER TABLE "code_request" ADD CONSTRAINT "code_request_nim_asisten_nim_fk" FOREIGN KEY ("nim") REFERENCES "public"."asisten"("nim") ON DELETE cascade ON UPDATE no action;