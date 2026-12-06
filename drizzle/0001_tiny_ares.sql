CREATE TABLE "interviews" (
	"id" serial PRIMARY KEY NOT NULL,
	"applicant_id" text NOT NULL,
	"tanggal" text NOT NULL,
	"jam" text DEFAULT '' NOT NULL,
	"alamat" text DEFAULT '' NOT NULL,
	"catatan" text DEFAULT '' NOT NULL,
	"hasil" text DEFAULT '' NOT NULL,
	"hasil_catatan" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_sessions" (
	"id" serial PRIMARY KEY NOT NULL,
	"token" text NOT NULL,
	"user_id" integer NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "user_sessions_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"nama" text NOT NULL,
	"username" text NOT NULL,
	"pin_hash" text NOT NULL,
	"role" text DEFAULT 'hrd' NOT NULL,
	"aktif" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "users_username_unique" UNIQUE("username")
);
--> statement-breakpoint
ALTER TABLE "activity_log" ALTER COLUMN "actor" SET DEFAULT '';--> statement-breakpoint
ALTER TABLE "activity_log" ADD COLUMN "prev_status" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "activity_log" ADD COLUMN "new_status" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "interviews" ADD CONSTRAINT "interviews_applicant_id_applicants_id_fk" FOREIGN KEY ("applicant_id") REFERENCES "public"."applicants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_sessions" ADD CONSTRAINT "user_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;