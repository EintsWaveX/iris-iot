CREATE TABLE "seelabs_giliran" (
	"id" serial PRIMARY KEY NOT NULL,
	"nim" text NOT NULL,
	"kunci" text,
	"mulai" timestamp with time zone NOT NULL,
	"aktif" timestamp with time zone NOT NULL,
	"denyut" timestamp with time zone NOT NULL,
	"tutup" timestamp with time zone,
	"selesai" timestamp with time zone,
	"cara" text,
	"oleh" text
);
--> statement-breakpoint
ALTER TABLE "seelabs_giliran" ADD CONSTRAINT "seelabs_giliran_nim_asisten_nim_fk" FOREIGN KEY ("nim") REFERENCES "public"."asisten"("nim") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "seelabs_giliran_satu" ON "seelabs_giliran" USING btree ((true)) WHERE "seelabs_giliran"."selesai" is null;--> statement-breakpoint
CREATE INDEX "seelabs_giliran_mulai_idx" ON "seelabs_giliran" USING btree ("mulai");