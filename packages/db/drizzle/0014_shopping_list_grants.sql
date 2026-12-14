ALTER TABLE "resource_grants" DROP CONSTRAINT "resource_grants_one_resource";--> statement-breakpoint
ALTER TABLE "resource_grants" ADD COLUMN "shopping_list_id" uuid;--> statement-breakpoint
ALTER TABLE "resource_grants" ADD CONSTRAINT "resource_grants_shopping_list_id_shopping_lists_id_fk" FOREIGN KEY ("shopping_list_id") REFERENCES "public"."shopping_lists"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "resource_grants_shopping_list_idx" ON "resource_grants" USING btree ("shopping_list_id","household_id");--> statement-breakpoint
ALTER TABLE "resource_grants" ADD CONSTRAINT "resource_grants_one_resource" CHECK (num_nonnulls("resource_grants"."recipe_id", "resource_grants"."collection_id", "resource_grants"."shopping_list_id") = 1);