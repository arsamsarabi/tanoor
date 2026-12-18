CREATE TABLE "user_blocks" (
	"user_id" text NOT NULL,
	"blocks_user_id" text NOT NULL,
	"date_created" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_blocks_user_id_blocks_user_id_pk" PRIMARY KEY("user_id","blocks_user_id"),
	CONSTRAINT "user_blocks_not_self" CHECK ("user_blocks"."user_id" <> "user_blocks"."blocks_user_id")
);
--> statement-breakpoint
CREATE TABLE "user_follows" (
	"user_id" text NOT NULL,
	"follows_user_id" text NOT NULL,
	"date_created" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_follows_user_id_follows_user_id_pk" PRIMARY KEY("user_id","follows_user_id"),
	CONSTRAINT "user_follows_not_self" CHECK ("user_follows"."user_id" <> "user_follows"."follows_user_id")
);
--> statement-breakpoint
ALTER TABLE "instance_settings" ADD COLUMN "social" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "user_blocks" ADD CONSTRAINT "user_blocks_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_blocks" ADD CONSTRAINT "user_blocks_blocks_user_id_users_id_fk" FOREIGN KEY ("blocks_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_follows" ADD CONSTRAINT "user_follows_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_follows" ADD CONSTRAINT "user_follows_follows_user_id_users_id_fk" FOREIGN KEY ("follows_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "user_blocks_blocks_idx" ON "user_blocks" USING btree ("blocks_user_id");--> statement-breakpoint
CREATE INDEX "user_follows_follows_idx" ON "user_follows" USING btree ("follows_user_id");