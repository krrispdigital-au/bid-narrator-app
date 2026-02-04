DO $$ BEGIN
  CREATE TYPE "public"."cdr_policy_type" AS ENUM('overview', 'terms', 'eligibility', 'fees_and_pricing', 'bundle', 'application');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  CREATE TYPE "public"."cdr_bank" AS ENUM('cba', 'nab', 'westpac', 'macquarie');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  CREATE TYPE "public"."cdr_sync_status" AS ENUM('success', 'partial', 'failed', 'version_mismatch');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
CREATE TABLE "cdr_policies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bank" "cdr_bank" NOT NULL,
	"external_product_id" text NOT NULL,
	"product_name" text NOT NULL,
	"policy_type" "cdr_policy_type" NOT NULL,
	"policy_url" text NOT NULL,
	"title" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"last_verified_at" timestamp with time zone,
	"last_http_status" text,
	"cdr_last_updated" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cdr_policy_sync_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bank" "cdr_bank" NOT NULL,
	"policies_found" text DEFAULT '0' NOT NULL,
	"policies_created" text DEFAULT '0' NOT NULL,
	"policies_updated" text DEFAULT '0' NOT NULL,
	"policies_deactivated" text DEFAULT '0' NOT NULL,
	"status" text NOT NULL,
	"error_message" text,
	"sync_started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sync_completed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "cdr_bank_health" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bank" "cdr_bank" NOT NULL,
	"is_healthy" boolean DEFAULT false NOT NULL,
	"last_successful_sync" timestamp with time zone,
	"last_sync_attempt" timestamp with time zone,
	"consecutive_failures" integer DEFAULT 0 NOT NULL,
	"current_api_version" text,
	"products_count" integer DEFAULT 0,
	"last_rate_change" timestamp with time zone,
	"avg_response_time_ms" integer,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cdr_bank_health_bank_unique" UNIQUE("bank")
);
--> statement-breakpoint
CREATE TABLE "cdr_rate_alerts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bank" "cdr_bank" NOT NULL,
	"product_id" uuid,
	"product_name" text NOT NULL,
	"change_type" text NOT NULL,
	"field_changed" text NOT NULL,
	"old_value" text,
	"new_value" text,
	"change_percentage" numeric(10, 4),
	"alert_sent" boolean DEFAULT false NOT NULL,
	"alert_sent_at" timestamp with time zone,
	"acknowledged" boolean DEFAULT false NOT NULL,
	"acknowledged_by" uuid,
	"acknowledged_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cdr_sync_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bank" "cdr_bank" NOT NULL,
	"sync_started_at" timestamp with time zone NOT NULL,
	"sync_completed_at" timestamp with time zone,
	"status" "cdr_sync_status" NOT NULL,
	"requested_version" text NOT NULL,
	"actual_version" text,
	"min_supported_version" text,
	"max_supported_version" text,
	"products_fetched" integer DEFAULT 0,
	"products_created" integer DEFAULT 0,
	"products_updated" integer DEFAULT 0,
	"error_code" text,
	"error_message" text,
	"response_headers" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "cdr_policies_bank_idx" ON "cdr_policies" USING btree ("bank");--> statement-breakpoint
CREATE INDEX "cdr_policies_product_id_idx" ON "cdr_policies" USING btree ("external_product_id");--> statement-breakpoint
CREATE INDEX "cdr_policies_policy_type_idx" ON "cdr_policies" USING btree ("policy_type");--> statement-breakpoint
CREATE INDEX "cdr_policies_is_active_idx" ON "cdr_policies" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "cdr_policies_unique_idx" ON "cdr_policies" USING btree ("bank","external_product_id","policy_type");--> statement-breakpoint
CREATE INDEX "cdr_policy_sync_logs_bank_idx" ON "cdr_policy_sync_logs" USING btree ("bank");--> statement-breakpoint
CREATE INDEX "cdr_policy_sync_logs_started_at_idx" ON "cdr_policy_sync_logs" USING btree ("sync_started_at");--> statement-breakpoint
CREATE INDEX "cdr_bank_health_bank_idx" ON "cdr_bank_health" USING btree ("bank");--> statement-breakpoint
CREATE INDEX "cdr_bank_health_is_healthy_idx" ON "cdr_bank_health" USING btree ("is_healthy");--> statement-breakpoint
CREATE INDEX "cdr_rate_alerts_bank_idx" ON "cdr_rate_alerts" USING btree ("bank");--> statement-breakpoint
CREATE INDEX "cdr_rate_alerts_alert_sent_idx" ON "cdr_rate_alerts" USING btree ("alert_sent");--> statement-breakpoint
CREATE INDEX "cdr_rate_alerts_acknowledged_idx" ON "cdr_rate_alerts" USING btree ("acknowledged");--> statement-breakpoint
CREATE INDEX "cdr_rate_alerts_created_at_idx" ON "cdr_rate_alerts" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "cdr_sync_logs_bank_idx" ON "cdr_sync_logs" USING btree ("bank");--> statement-breakpoint
CREATE INDEX "cdr_sync_logs_status_idx" ON "cdr_sync_logs" USING btree ("status");--> statement-breakpoint
CREATE INDEX "cdr_sync_logs_started_at_idx" ON "cdr_sync_logs" USING btree ("sync_started_at");