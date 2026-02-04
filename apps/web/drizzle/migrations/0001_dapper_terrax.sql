ALTER TABLE "lender_policies" DROP CONSTRAINT "lender_policies_superseded_by_lender_policies_id_fk";
--> statement-breakpoint
ALTER TABLE "bid_narratives" ADD COLUMN "generation_metrics" jsonb;