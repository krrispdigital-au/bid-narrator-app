/**
 * CDR Policy Sync Service
 *
 * Syncs policy URLs from CDR product data into local database
 * for real-time access to bank policy documents.
 */

import { db } from "@/lib/drizzle/db";
import {
  cdrPolicies,
  cdrPolicySyncLogs,
  type CdrPolicy,
  type CdrPolicyType,
} from "@/lib/drizzle/schema";
import { eq, and, inArray } from "drizzle-orm";
import { CDR_BANKS, type CDRProductDetail } from "./types";
import { fetchBankProducts, fetchProductDetails } from "./cdrService";

// Policy type mapping from CDR additionalInformation fields
const POLICY_TYPE_MAP: Record<string, CdrPolicyType> = {
  overviewUri: "overview",
  termsUri: "terms",
  eligibilityUri: "eligibility",
  feesAndPricingUri: "fees_and_pricing",
  bundleUri: "bundle",
};

const POLICY_TYPE_LABELS: Record<CdrPolicyType, string> = {
  overview: "Product Overview",
  terms: "Terms & Conditions",
  eligibility: "Eligibility Criteria",
  fees_and_pricing: "Fees & Pricing",
  bundle: "Bundle Information",
  application: "Application Process",
};

interface PolicyExtract {
  policyType: CdrPolicyType;
  url: string;
}

interface PolicySyncResult {
  bank: string;
  success: boolean;
  policiesFound: number;
  policiesCreated: number;
  policiesUpdated: number;
  policiesDeactivated: number;
  duration: number;
  error?: string;
}

/**
 * Extract policy URLs from a CDR product
 */
function extractPoliciesFromProduct(product: CDRProductDetail): PolicyExtract[] {
  const policies: PolicyExtract[] = [];

  // Log what we're getting from additionalInformation
  if (product.additionalInformation) {
    console.log(`[CDR-POLICY] Product ${product.name} additionalInformation:`,
      JSON.stringify(product.additionalInformation, null, 2));

    for (const [field, policyType] of Object.entries(POLICY_TYPE_MAP)) {
      const url = product.additionalInformation[field as keyof typeof product.additionalInformation];
      if (url && typeof url === "string" && url.startsWith("http")) {
        policies.push({ policyType, url });
        console.log(`[CDR-POLICY] Found ${policyType}: ${url}`);
      }
    }
  } else {
    console.log(`[CDR-POLICY] Product ${product.name} has no additionalInformation`);
  }

  // Extract application URL
  if (product.applicationUri && product.applicationUri.startsWith("http")) {
    policies.push({ policyType: "application", url: product.applicationUri });
    console.log(`[CDR-POLICY] Found application URL: ${product.applicationUri}`);
  }

  return policies;
}

/**
 * Verify a policy URL is still accessible
 */
async function verifyPolicyUrl(url: string): Promise<{ status: string; accessible: boolean }> {
  try {
    const response = await fetch(url, {
      method: "HEAD",
      signal: AbortSignal.timeout(5000),
    });
    return {
      status: response.status.toString(),
      accessible: response.ok,
    };
  } catch {
    return {
      status: "error",
      accessible: false,
    };
  }
}

/**
 * Sync policies for a single bank
 */
export async function syncBankPolicies(bankId: string): Promise<PolicySyncResult> {
  const startTime = Date.now();
  const bankConfig = CDR_BANKS[bankId];

  if (!bankConfig) {
    return {
      bank: bankId,
      success: false,
      policiesFound: 0,
      policiesCreated: 0,
      policiesUpdated: 0,
      policiesDeactivated: 0,
      duration: 0,
      error: `Unknown bank: ${bankId}`,
    };
  }

  // Create sync log entry
  const [syncLog] = await db
    .insert(cdrPolicySyncLogs)
    .values({
      bank: bankId as "cba" | "nab" | "westpac" | "anz" | "macquarie",
      status: "in_progress",
    })
    .returning();

  try {
    // Fetch all products for this bank
    console.log(`[CDR-POLICY] Fetching products for ${bankId}...`);
    const products = await fetchBankProducts(bankId);
    console.log(`[CDR-POLICY] Found ${products.length} products for ${bankId}`);

    let policiesFound = 0;
    let policiesCreated = 0;
    let policiesUpdated = 0;
    const seenPolicyKeys = new Set<string>();

    // Process each product
    for (const productSummary of products) {
      try {
        console.log(`[CDR-POLICY] Fetching details for product: ${productSummary.name}`);
        // Fetch product details to get policy URLs
        const productDetail = await fetchProductDetails(bankId, productSummary.productId);

        if (!productDetail) {
          console.log(`[CDR-POLICY] No details returned for ${productSummary.productId}`);
          continue;
        }

        // Extract policies from product
        const policies = extractPoliciesFromProduct(productDetail);
        policiesFound += policies.length;

        for (const policy of policies) {
          const policyKey = `${bankId}:${productSummary.productId}:${policy.policyType}`;
          seenPolicyKeys.add(policyKey);

          // Generate title
          const title = `${bankConfig.shortName} ${productSummary.name} - ${POLICY_TYPE_LABELS[policy.policyType]}`;

          // Check if policy exists
          const existing = await db
            .select()
            .from(cdrPolicies)
            .where(
              and(
                eq(cdrPolicies.bank, bankId as "cba" | "nab" | "westpac" | "anz" | "macquarie"),
                eq(cdrPolicies.external_product_id, productSummary.productId),
                eq(cdrPolicies.policy_type, policy.policyType)
              )
            )
            .limit(1);

          if (existing.length > 0) {
            // Update existing policy
            if (existing[0].policy_url !== policy.url || !existing[0].is_active) {
              await db
                .update(cdrPolicies)
                .set({
                  policy_url: policy.url,
                  title,
                  is_active: true,
                  cdr_last_updated: productDetail.lastUpdated
                    ? new Date(productDetail.lastUpdated)
                    : new Date(),
                  updated_at: new Date(),
                })
                .where(eq(cdrPolicies.id, existing[0].id));
              policiesUpdated++;
            }
          } else {
            // Create new policy
            await db.insert(cdrPolicies).values({
              bank: bankId as "cba" | "nab" | "westpac" | "anz" | "macquarie",
              external_product_id: productSummary.productId,
              product_name: productSummary.name,
              policy_type: policy.policyType,
              policy_url: policy.url,
              title,
              is_active: true,
              cdr_last_updated: productDetail.lastUpdated
                ? new Date(productDetail.lastUpdated)
                : new Date(),
            });
            policiesCreated++;
          }
        }
      } catch (productError) {
        console.error(
          `[CDR-POLICY] Error processing product ${productSummary.productId}:`,
          productError
        );
      }
    }

    // Deactivate policies for products no longer in CDR
    const allBankPolicies = await db
      .select()
      .from(cdrPolicies)
      .where(
        and(
          eq(cdrPolicies.bank, bankId as "cba" | "nab" | "westpac" | "anz" | "macquarie"),
          eq(cdrPolicies.is_active, true)
        )
      );

    let policiesDeactivated = 0;
    for (const policy of allBankPolicies) {
      const key = `${bankId}:${policy.external_product_id}:${policy.policy_type}`;
      if (!seenPolicyKeys.has(key)) {
        await db
          .update(cdrPolicies)
          .set({ is_active: false, updated_at: new Date() })
          .where(eq(cdrPolicies.id, policy.id));
        policiesDeactivated++;
      }
    }

    const duration = Date.now() - startTime;

    // Update sync log
    await db
      .update(cdrPolicySyncLogs)
      .set({
        status: "success",
        policies_found: policiesFound.toString(),
        policies_created: policiesCreated.toString(),
        policies_updated: policiesUpdated.toString(),
        policies_deactivated: policiesDeactivated.toString(),
        sync_completed_at: new Date(),
      })
      .where(eq(cdrPolicySyncLogs.id, syncLog.id));

    console.log(
      `[CDR-POLICY] Synced ${bankId}: ${policiesFound} found, ${policiesCreated} created, ${policiesUpdated} updated, ${policiesDeactivated} deactivated`
    );

    return {
      bank: bankId,
      success: true,
      policiesFound,
      policiesCreated,
      policiesUpdated,
      policiesDeactivated,
      duration,
    };
  } catch (error) {
    const duration = Date.now() - startTime;
    const errorMessage = error instanceof Error ? error.message : "Unknown error";

    // Update sync log with error
    await db
      .update(cdrPolicySyncLogs)
      .set({
        status: "failed",
        error_message: errorMessage,
        sync_completed_at: new Date(),
      })
      .where(eq(cdrPolicySyncLogs.id, syncLog.id));

    console.error(`[CDR-POLICY] Failed to sync ${bankId}:`, error);

    return {
      bank: bankId,
      success: false,
      policiesFound: 0,
      policiesCreated: 0,
      policiesUpdated: 0,
      policiesDeactivated: 0,
      duration,
      error: errorMessage,
    };
  }
}

/**
 * Sync policies for all supported banks
 */
export async function syncAllBankPolicies(): Promise<PolicySyncResult[]> {
  const results: PolicySyncResult[] = [];

  for (const bankId of Object.keys(CDR_BANKS)) {
    const result = await syncBankPolicies(bankId);
    results.push(result);
  }

  return results;
}

/**
 * Get all active CDR policies
 */
export async function getActiveCdrPolicies(): Promise<CdrPolicy[]> {
  return db
    .select()
    .from(cdrPolicies)
    .where(eq(cdrPolicies.is_active, true))
    .orderBy(cdrPolicies.bank, cdrPolicies.product_name, cdrPolicies.policy_type);
}

/**
 * Get CDR policies for a specific bank
 */
export async function getBankCdrPolicies(bankId: string): Promise<CdrPolicy[]> {
  return db
    .select()
    .from(cdrPolicies)
    .where(
      and(
        eq(cdrPolicies.bank, bankId as "cba" | "nab" | "westpac" | "anz" | "macquarie"),
        eq(cdrPolicies.is_active, true)
      )
    )
    .orderBy(cdrPolicies.product_name, cdrPolicies.policy_type);
}

/**
 * Get CDR policies by type across all banks
 */
export async function getCdrPoliciesByType(
  policyType: CdrPolicyType
): Promise<CdrPolicy[]> {
  return db
    .select()
    .from(cdrPolicies)
    .where(
      and(
        eq(cdrPolicies.policy_type, policyType),
        eq(cdrPolicies.is_active, true)
      )
    )
    .orderBy(cdrPolicies.bank, cdrPolicies.product_name);
}

/**
 * Verify and update status of policy URLs
 * Run periodically to detect broken links
 */
export async function verifyPolicyUrls(
  bankId?: string
): Promise<{ verified: number; broken: number }> {
  const query = bankId
    ? db
        .select()
        .from(cdrPolicies)
        .where(
          and(
            eq(cdrPolicies.bank, bankId as "cba" | "nab" | "westpac" | "anz" | "macquarie"),
            eq(cdrPolicies.is_active, true)
          )
        )
    : db.select().from(cdrPolicies).where(eq(cdrPolicies.is_active, true));

  const policies = await query;
  let verified = 0;
  let broken = 0;

  for (const policy of policies) {
    const result = await verifyPolicyUrl(policy.policy_url);

    await db
      .update(cdrPolicies)
      .set({
        last_verified_at: new Date(),
        last_http_status: result.status,
        updated_at: new Date(),
      })
      .where(eq(cdrPolicies.id, policy.id));

    if (result.accessible) {
      verified++;
    } else {
      broken++;
    }
  }

  return { verified, broken };
}
