CREATE TABLE "media_assets" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_user_id" text NOT NULL,
	"recipe_id" uuid,
	"state" text DEFAULT 'pending' NOT NULL,
	"failure" text,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"date_created" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_assets_state_vocab" CHECK ("media_assets"."state" in ('pending','processing','ready','failed'))
);
--> statement-breakpoint
CREATE TABLE "media_variants" (
	"asset_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"storage_key" text NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"bytes" integer NOT NULL,
	"pipeline_version" integer NOT NULL,
	CONSTRAINT "media_variants_asset_id_kind_pk" PRIMARY KEY("asset_id","kind"),
	CONSTRAINT "media_variants_kind_vocab" CHECK ("media_variants"."kind" in ('original','thumb','display'))
);
--> statement-breakpoint
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_variants" ADD CONSTRAINT "media_variants_asset_id_media_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."media_assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "media_assets_recipe_idx" ON "media_assets" USING btree ("recipe_id");--> statement-breakpoint
CREATE INDEX "media_assets_owner_idx" ON "media_assets" USING btree ("owner_user_id");--> statement-breakpoint
CREATE INDEX "media_assets_unattached_idx" ON "media_assets" USING btree ("date_created") WHERE "media_assets"."recipe_id" is null;