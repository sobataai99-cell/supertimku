CREATE TABLE "activity_log" (
	"id" serial PRIMARY KEY NOT NULL,
	"applicant_id" text NOT NULL,
	"actor" text DEFAULT 'Ifa' NOT NULL,
	"action" text NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "applicants" (
	"id" text PRIMARY KEY NOT NULL,
	"campaign_id" text NOT NULL,
	"timestamp" text DEFAULT '' NOT NULL,
	"email" text DEFAULT '' NOT NULL,
	"nama" text NOT NULL,
	"no_wa" text DEFAULT '' NOT NULL,
	"domisili" text DEFAULT '' NOT NULL,
	"posisi" text DEFAULT '' NOT NULL,
	"posisi_asli" text DEFAULT '' NOT NULL,
	"pengalaman_sablon" text DEFAULT '' NOT NULL,
	"tempat_tanggal_lahir" text DEFAULT '' NOT NULL,
	"usia" integer,
	"usia_asli" text DEFAULT '' NOT NULL,
	"sim_c" text DEFAULT '' NOT NULL,
	"kerja_terakhir" text DEFAULT '' NOT NULL,
	"sebab_keluar" text DEFAULT '' NOT NULL,
	"gaji" text DEFAULT '' NOT NULL,
	"cv_link" text DEFAULT '' NOT NULL,
	"jobdesk" text DEFAULT '' NOT NULL,
	"source" text DEFAULT 'Google Form' NOT NULL,
	"status" text DEFAULT 'baru' NOT NULL,
	"form_score" integer,
	"ai_score" integer,
	"ai_recommendation" text DEFAULT '' NOT NULL,
	"ai_notes" text DEFAULT '' NOT NULL,
	"drop_reason" text DEFAULT '' NOT NULL,
	"drop_stage" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "campaigns" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"positions" text DEFAULT '' NOT NULL,
	"sources" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'Aktif' NOT NULL,
	"target_hires" integer DEFAULT 6 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "screening_steps" (
	"id" serial PRIMARY KEY NOT NULL,
	"applicant_id" text NOT NULL,
	"stage" text NOT NULL,
	"status" text DEFAULT 'belum' NOT NULL,
	"score" integer,
	"notes" text DEFAULT '' NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "applicants" ADD CONSTRAINT "applicants_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "screening_steps" ADD CONSTRAINT "screening_steps_applicant_id_applicants_id_fk" FOREIGN KEY ("applicant_id") REFERENCES "public"."applicants"("id") ON DELETE no action ON UPDATE no action;