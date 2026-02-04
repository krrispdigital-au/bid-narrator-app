/**
 * Lender Context Service
 *
 * Provides hybrid context retrieval for BID narrative generation:
 * 1. Structured data from lender_products table (rates, fees, features)
 * 2. Policy context from RAG (document_chunks) filtered by lender policies
 *
 * This service implements the "three-layer" data model for ASIC RG 273 compliance.
 */

import { db } from "@/lib/drizzle/db";
import {
  lenders,
  lenderProducts,
  lenderPolicies,
  documentChunks,
  documents,
} from "@/lib/drizzle/schema";
import { eq, inArray, and, isNull, or, lte, gte, sql } from "drizzle-orm";
import { getTextEmbeddingService } from "@/lib/embeddings/text-embeddings";
import type { ClientScenario } from "@/lib/drizzle/schema";
import type { RequiredFeatures } from "@/lib/drizzle/schema/client_scenarios";

// Structured product data for comparison
export interface LenderProductData {
  lender_id: string;
  lender_name: string;
  lender_short_name: string;
  product_id: string;
  product_name: string;
  interest_rate: string;
  comparison_rate: string | null;
  application_fee: string;
  annual_fee: string;
  monthly_fee: string;
  discharge_fee: string;
  min_loan_amount: number | null;
  max_loan_amount: number | null;
  max_lvr: string | null;
  repayment_type: string;
  loan_purpose: string;
  rate_type: string;
  features: RequiredFeatures;
  typical_turnaround_days: number | null;
  upfront_commission_percentage: string | null;
  trail_commission_percentage: string | null;
}

// Policy context from RAG
export interface PolicyContext {
  lender_id: string;
  lender_name: string;
  policy_type: string;
  document_filename: string;
  content: string;
  similarity: number;
}

// Combined context for narrative generation
export interface LenderContext {
  structuredData: {
    lenders: Array<{
      id: string;
      name: string;
      short_name: string;
      products: LenderProductData[];
    }>;
  };
  policyContext: PolicyContext[];
  scenarioSummary: string;
}

/**
 * Build a query string from the scenario for RAG search
 */
function buildScenarioQuery(scenario: ClientScenario): string {
  const parts: string[] = [];

  // Loan purpose and amount
  parts.push(
    `${scenario.loan_purpose.replace(/_/g, " ")} loan for $${scenario.target_loan_amount.toLocaleString()}`
  );

  // Repayment type
  if (scenario.repayment_preference === "io") {
    parts.push("interest only lending policy");
  }

  // Income type
  if (scenario.income_type === "self_employed") {
    parts.push("self-employed borrower policy");
  } else if (scenario.income_type === "contractor") {
    parts.push("contractor income policy");
  }

  // Residency
  if (scenario.residency_status === "visa_holder") {
    parts.push("visa holder lending policy");
  } else if (scenario.residency_status === "foreign") {
    parts.push("foreign national lending policy");
  }

  // Credit issues
  if (scenario.has_credit_issues) {
    parts.push("credit impaired borrower policy adverse credit");
  }

  // Turnaround
  if (scenario.turnaround_urgency === "urgent") {
    parts.push("fast turnaround priority assessment");
  }

  // Required features
  const features = scenario.required_features as RequiredFeatures;
  if (features.offset_account) parts.push("offset account policy");
  if (features.split_loan) parts.push("split loan facility");

  return parts.join(" ");
}

/**
 * Get structured product data for selected lenders
 */
async function getStructuredProductData(
  lenderIds: string[],
  scenario: ClientScenario
): Promise<LenderContext["structuredData"]> {
  // Get lenders with their products
  const lenderData = await db
    .select({
      lender_id: lenders.id,
      lender_name: lenders.name,
      lender_short_name: lenders.short_name,
    })
    .from(lenders)
    .where(and(inArray(lenders.id, lenderIds), eq(lenders.is_active, true)));

  // Get all active products for these lenders
  const products = await db
    .select({
      id: lenderProducts.id,
      lender_id: lenderProducts.lender_id,
      product_name: lenderProducts.product_name,
      interest_rate: lenderProducts.interest_rate,
      comparison_rate: lenderProducts.comparison_rate,
      application_fee: lenderProducts.application_fee,
      annual_fee: lenderProducts.annual_fee,
      monthly_fee: lenderProducts.monthly_fee,
      discharge_fee: lenderProducts.discharge_fee,
      min_loan_amount: lenderProducts.min_loan_amount,
      max_loan_amount: lenderProducts.max_loan_amount,
      max_lvr: lenderProducts.max_lvr,
      repayment_type: lenderProducts.repayment_type,
      loan_purpose: lenderProducts.loan_purpose,
      rate_type: lenderProducts.rate_type,
      features: lenderProducts.features,
      typical_turnaround_days: lenderProducts.typical_turnaround_days,
      upfront_commission_percentage: lenderProducts.upfront_commission_percentage,
      trail_commission_percentage: lenderProducts.trail_commission_percentage,
    })
    .from(lenderProducts)
    .where(
      and(
        inArray(lenderProducts.lender_id, lenderIds),
        eq(lenderProducts.is_active, true),
        // Filter by loan purpose compatibility
        or(
          eq(lenderProducts.loan_purpose, "both"),
          eq(
            lenderProducts.loan_purpose,
            scenario.loan_purpose.includes("investment")
              ? "investment"
              : "owner_occupied"
          )
        ),
        // Filter by repayment type compatibility
        or(
          eq(lenderProducts.repayment_type, "both"),
          eq(
            lenderProducts.repayment_type,
            scenario.repayment_preference as "pi" | "io" | "both"
          )
        )
      )
    );

  // Group products by lender
  // Data preprocessing: Filter out placeholder products with zero or null interest rates
  const validProducts = products.filter((p) => {
    const rate = parseFloat(p.interest_rate || "0");
    return rate > 0 && p.interest_rate !== "0.0000";
  });

  console.log(
    `[DATA-PREPROCESS] Filtered ${products.length - validProducts.length} zero-rate products (${products.length} -> ${validProducts.length})`
  );

  const lendersWithProducts = lenderData.map((lender) => {
    const lenderProducts = validProducts
      .filter((p) => p.lender_id === lender.lender_id)
      .map((p): LenderProductData => ({
        lender_id: lender.lender_id,
        lender_name: lender.lender_name,
        lender_short_name: lender.lender_short_name,
        product_id: p.id,
        product_name: p.product_name,
        interest_rate: p.interest_rate,
        comparison_rate: p.comparison_rate,
        application_fee: p.application_fee ?? "0",
        annual_fee: p.annual_fee ?? "0",
        monthly_fee: p.monthly_fee ?? "0",
        discharge_fee: p.discharge_fee ?? "0",
        min_loan_amount: p.min_loan_amount,
        max_loan_amount: p.max_loan_amount,
        max_lvr: p.max_lvr,
        repayment_type: p.repayment_type,
        loan_purpose: p.loan_purpose,
        rate_type: p.rate_type,
        features: (p.features as RequiredFeatures) ?? {
          offset_account: false,
          redraw_facility: false,
          split_loan: false,
          portable: false,
          extra_repayments: false,
          repayment_holiday: false,
        },
        typical_turnaround_days: p.typical_turnaround_days,
        upfront_commission_percentage: p.upfront_commission_percentage,
        trail_commission_percentage: p.trail_commission_percentage,
      }));

    return {
      id: lender.lender_id,
      name: lender.lender_name,
      short_name: lender.lender_short_name,
      products: lenderProducts,
    };
  });

  return { lenders: lendersWithProducts };
}

/**
 * Get policy context from RAG for selected lenders
 */
async function getPolicyContext(
  lenderIds: string[],
  scenario: ClientScenario
): Promise<PolicyContext[]> {
  const now = new Date();

  // Get current policy document IDs for the selected lenders
  const policies = await db
    .select({
      lender_id: lenderPolicies.lender_id,
      document_id: lenderPolicies.document_id,
      policy_type: lenderPolicies.policy_type,
      lender_name: lenders.name,
      document_filename: documents.filename,
    })
    .from(lenderPolicies)
    .innerJoin(lenders, eq(lenderPolicies.lender_id, lenders.id))
    .innerJoin(documents, eq(lenderPolicies.document_id, documents.id))
    .where(
      and(
        inArray(lenderPolicies.lender_id, lenderIds),
        eq(lenderPolicies.is_current, true),
        // Effective date check
        lte(lenderPolicies.effective_from, now),
        or(
          isNull(lenderPolicies.effective_to),
          gte(lenderPolicies.effective_to, now)
        )
      )
    );

  if (policies.length === 0) {
    console.log("No policy documents found for selected lenders");
    return [];
  }

  const documentIds = policies.map((p) => p.document_id);

  // Build search query from scenario
  const searchQuery = buildScenarioQuery(scenario);
  console.log("Policy search query:", searchQuery);

  try {
    // Generate embedding for the search query
    const queryEmbedding = await getTextEmbeddingService().generateTextEmbedding(
      searchQuery,
      "RETRIEVAL_QUERY"
    );

    // Search document chunks filtered by our policy document IDs
    // Using raw SQL for vector similarity with document filter
    const chunks = await db.execute<{
      chunk_id: string;
      document_id: string;
      content: string;
      similarity: number;
    }>(sql`
      SELECT
        dc.id as chunk_id,
        dc.document_id,
        dc.content,
        1 - (dc.text_embedding <=> ${JSON.stringify(queryEmbedding)}::vector) as similarity
      FROM document_chunks dc
      WHERE dc.document_id = ANY(${documentIds}::uuid[])
        AND dc.text_embedding IS NOT NULL
      ORDER BY dc.text_embedding <=> ${JSON.stringify(queryEmbedding)}::vector
      LIMIT 15
    `);

    // Map chunks back to lender/policy info
    // Drizzle execute returns array directly (RowList), cast to array for iteration
    const chunkRows = chunks as unknown as Array<{
      chunk_id: string;
      document_id: string;
      content: string;
      similarity: number;
    }>;
    const policyContext: PolicyContext[] = chunkRows
      .filter((chunk) => chunk.similarity > 0.5)
      .map((chunk) => {
        const policy = policies.find((p) => p.document_id === chunk.document_id);
        return {
          lender_id: policy?.lender_id ?? "",
          lender_name: policy?.lender_name ?? "",
          policy_type: policy?.policy_type ?? "",
          document_filename: policy?.document_filename ?? "",
          content: chunk.content,
          similarity: chunk.similarity,
        };
      });

    console.log(`Found ${policyContext.length} relevant policy chunks`);
    return policyContext;
  } catch (error) {
    console.error("Policy RAG search failed:", error);
    // Return empty context - narrative can still be generated from structured data
    return [];
  }
}

/**
 * Build scenario summary for the AI prompt
 */
function buildScenarioSummary(scenario: ClientScenario): string {
  const features = scenario.required_features as RequiredFeatures;
  const enabledFeatures = Object.entries(features)
    .filter(([, enabled]) => enabled)
    .map(([key]) => key.replace(/_/g, " "))
    .join(", ");

  return `
## Client Scenario Summary

**Client Reference:** ${scenario.client_reference}
**Loan Purpose:** ${scenario.loan_purpose.replace(/_/g, " ")}
**Target Loan Amount:** $${scenario.target_loan_amount.toLocaleString()}
**Loan Term:** ${scenario.target_term_years} years
**Repayment Type:** ${scenario.repayment_preference === "pi" ? "Principal & Interest" : "Interest Only"}
${scenario.repayment_preference === "io" ? `**IO Justification:** ${scenario.io_reason}` : ""}

**Income Type:** ${scenario.income_type.replace(/_/g, " ")}
**Gross Annual Income:** $${scenario.gross_annual_income.toLocaleString()}
${scenario.employment_duration_months ? `**Employment Duration:** ${scenario.employment_duration_months} months` : ""}
${scenario.deposit_amount ? `**Deposit:** $${scenario.deposit_amount.toLocaleString()}` : ""}
${scenario.equity_amount ? `**Equity:** $${scenario.equity_amount.toLocaleString()}` : ""}

**Residency Status:** ${scenario.residency_status.replace(/_/g, " ")}
**Credit Issues:** ${scenario.has_credit_issues ? "Yes" : "No"}
${scenario.has_credit_issues ? `**Credit Issue Details:** ${scenario.credit_issue_description}` : ""}
**Turnaround Urgency:** ${scenario.turnaround_urgency}

**Required Features:** ${enabledFeatures || "None specified"}
**Future Plans:** ${scenario.future_changes}
${scenario.additional_circumstances ? `**Additional Circumstances:** ${scenario.additional_circumstances}` : ""}
`.trim();
}

/**
 * Get full lender context for narrative generation
 *
 * Combines:
 * 1. Structured product data (rates, fees, features)
 * 2. Policy context from RAG (credit guides, niche policies)
 * 3. Scenario summary for AI context
 */
export async function getLenderContextForScenario(
  scenario: ClientScenario
): Promise<LenderContext> {
  const lenderIds = scenario.selected_lender_ids;

  console.log(`Getting lender context for ${lenderIds.length} lenders`);

  // Fetch structured data and policy context in parallel
  const [structuredData, policyContext] = await Promise.all([
    getStructuredProductData(lenderIds, scenario),
    getPolicyContext(lenderIds, scenario),
  ]);

  const scenarioSummary = buildScenarioSummary(scenario);

  console.log("Lender context retrieved:", {
    lenderCount: structuredData.lenders.length,
    totalProducts: structuredData.lenders.reduce(
      (sum, l) => sum + l.products.length,
      0
    ),
    policyChunks: policyContext.length,
  });

  return {
    structuredData,
    policyContext,
    scenarioSummary,
  };
}

/**
 * Format lender context as a prompt section for the AI
 */
export function formatLenderContextForPrompt(context: LenderContext): string {
  const sections: string[] = [];

  // Scenario summary
  sections.push(context.scenarioSummary);

  // Structured product data
  sections.push("\n## Lender Product Comparison Data\n");

  for (const lender of context.structuredData.lenders) {
    sections.push(`### ${lender.name} (${lender.short_name})\n`);

    if (lender.products.length === 0) {
      sections.push("*No eligible products found for this scenario.*\n");
      continue;
    }

    for (const product of lender.products) {
      sections.push(`**${product.product_name}**`);
      sections.push(`- Interest Rate: ${product.interest_rate}%`);
      if (product.comparison_rate) {
        sections.push(`- Comparison Rate: ${product.comparison_rate}%`);
      }
      sections.push(`- Application Fee: $${product.application_fee}`);
      sections.push(`- Annual Fee: $${product.annual_fee}`);
      if (product.monthly_fee !== "0") {
        sections.push(`- Monthly Fee: $${product.monthly_fee}`);
      }
      sections.push(`- Discharge Fee: $${product.discharge_fee}`);
      if (product.max_lvr) {
        sections.push(`- Max LVR: ${product.max_lvr}%`);
      }
      if (product.typical_turnaround_days) {
        sections.push(`- Typical Turnaround: ${product.typical_turnaround_days} days`);
      }

      // Features
      const features = product.features;
      const enabledFeatures = Object.entries(features)
        .filter(([, enabled]) => enabled)
        .map(([key]) => key.replace(/_/g, " "));
      if (enabledFeatures.length > 0) {
        sections.push(`- Features: ${enabledFeatures.join(", ")}`);
      }

      // Commission (for conflict disclosure)
      if (product.upfront_commission_percentage) {
        sections.push(
          `- Upfront Commission: ${product.upfront_commission_percentage}%`
        );
      }
      if (product.trail_commission_percentage) {
        sections.push(`- Trail Commission: ${product.trail_commission_percentage}%`);
      }

      sections.push("");
    }
  }

  // Policy context from RAG
  if (context.policyContext.length > 0) {
    sections.push("\n## Relevant Lender Policy Information\n");

    // Group by lender
    const byLender = context.policyContext.reduce(
      (acc, ctx) => {
        if (!acc[ctx.lender_name]) acc[ctx.lender_name] = [];
        acc[ctx.lender_name].push(ctx);
        return acc;
      },
      {} as Record<string, PolicyContext[]>
    );

    for (const [lenderName, policies] of Object.entries(byLender)) {
      sections.push(`### ${lenderName} Policies\n`);
      for (const policy of policies) {
        sections.push(
          `**[${policy.policy_type.replace(/_/g, " ")}]** (${policy.document_filename})`
        );
        sections.push(policy.content);
        sections.push("");
      }
    }
  }

  return sections.join("\n");
}
