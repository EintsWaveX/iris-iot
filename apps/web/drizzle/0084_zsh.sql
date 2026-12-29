CREATE TABLE "audit_zsh" (
	"id" serial PRIMARY KEY NOT NULL,
	"pada" timestamp with time zone DEFAULT now() NOT NULL,
	"area" text NOT NULL,
	"sasaran" text NOT NULL,
	"isi" text NOT NULL,
	"sebelum" jsonb,
	"sesudah" jsonb,
	"bisa_urung" boolean DEFAULT false NOT NULL,
	"urung_dari" integer,
	"ip" text NOT NULL,
	CONSTRAINT "audit_zsh_urung_dari_unique" UNIQUE("urung_dari")
);
--> statement-breakpoint
CREATE TABLE "sesi_putus" (
	"siapa" text PRIMARY KEY NOT NULL,
	"sejak" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "zsh_masuk" (
	"id" serial PRIMARY KEY NOT NULL,
	"token_hash" text NOT NULL,
	"mulai" timestamp with time zone NOT NULL,
	"aktif" timestamp with time zone NOT NULL,
	"kode_pada" timestamp with time zone NOT NULL,
	"langkah" integer NOT NULL,
	"terkunci" boolean DEFAULT false NOT NULL,
	"selesai" timestamp with time zone,
	"ip" text NOT NULL,
	CONSTRAINT "zsh_masuk_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "audit_zsh" ADD CONSTRAINT "audit_zsh_urung_dari_audit_zsh_id_fk" FOREIGN KEY ("urung_dari") REFERENCES "public"."audit_zsh"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_zsh_pada_idx" ON "audit_zsh" USING btree ("pada");--> statement-breakpoint
CREATE UNIQUE INDEX "zsh_masuk_satu" ON "zsh_masuk" USING btree ((true)) WHERE "zsh_masuk"."selesai" is null;