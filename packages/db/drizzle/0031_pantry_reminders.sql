CREATE TABLE "pantry_reminder_sent" (
	"user_id" text NOT NULL,
	"item_id" uuid NOT NULL,
	"expires" date NOT NULL,
	"date_sent" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pantry_reminder_sent_user_id_item_id_expires_pk" PRIMARY KEY("user_id","item_id","expires")
);
--> statement-breakpoint
ALTER TABLE "user_preferences" ADD COLUMN "pantry_reminder_days" smallint;--> statement-breakpoint
ALTER TABLE "pantry_reminder_sent" ADD CONSTRAINT "pantry_reminder_sent_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pantry_reminder_sent" ADD CONSTRAINT "pantry_reminder_sent_item_id_shopping_list_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."shopping_list_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_pantry_reminder_days" CHECK ("user_preferences"."pantry_reminder_days" between 0 and 14);