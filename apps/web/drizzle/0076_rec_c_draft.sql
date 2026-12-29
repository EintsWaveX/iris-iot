CREATE TABLE "rec_c_draft" (
	"seat_id" integer NOT NULL,
	"problem_id" integer NOT NULL,
	"code" text NOT NULL,
	"rev" integer DEFAULT 1 NOT NULL,
	"tab" text,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rec_c_draft_seat_id_problem_id_pk" PRIMARY KEY("seat_id","problem_id")
);
--> statement-breakpoint
ALTER TABLE "rec_c_draft" ADD CONSTRAINT "rec_c_draft_seat_id_rec_exam_seat_id_fk" FOREIGN KEY ("seat_id") REFERENCES "public"."rec_exam_seat"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rec_c_draft" ADD CONSTRAINT "rec_c_draft_problem_id_rec_c_problem_id_fk" FOREIGN KEY ("problem_id") REFERENCES "public"."rec_c_problem"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "rec_c_draft_problem_idx" ON "rec_c_draft" USING btree ("problem_id");