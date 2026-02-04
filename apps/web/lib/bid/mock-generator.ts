/**
 * Mock BID Narrative Generator
 *
 * Returns pre-written narrative content for testing purposes.
 * Enable by setting USE_MOCK_AI=true in .env.local
 */

import type { ClientScenario } from "../drizzle/schema/client_scenarios";
import type { LenderContext } from "./lender-context-service";
import type {
  GeneratedNarrative,
  GenerationMetrics,
  LenderSnapshot,
  RAGSource,
} from "./narrative-generator";

/**
 * Check if mock AI is enabled
 */
export function isMockAIEnabled(): boolean {
  return process.env.USE_MOCK_AI === "true";
}

/**
 * Generate a mock BID narrative for testing
 */
export function generateMockNarrative(
  scenario: ClientScenario,
  context: LenderContext
): GeneratedNarrative {
  const lenders = context.structuredData.lenders;
  const startTime = Date.now();

  // Find the lender with the lowest interest rate as the "recommended" one
  let recommendedLender = lenders[0];
  let recommendedProduct = lenders[0]?.products[0];

  for (const lender of lenders) {
    for (const product of lender.products) {
      if (
        parseFloat(product.interest_rate) <
        parseFloat(recommendedProduct?.interest_rate || "999")
      ) {
        recommendedLender = lender;
        recommendedProduct = product;
      }
    }
  }

  // Build lender snapshots
  const lenderSnapshots: LenderSnapshot[] = [];
  for (const lender of lenders) {
    for (const product of lender.products) {
      lenderSnapshots.push({
        lender_id: lender.id,
        lender_name: lender.name,
        product_name: product.product_name,
        interest_rate: product.interest_rate,
        comparison_rate: product.comparison_rate,
        fees_total:
          parseFloat(product.application_fee || "0") +
          parseFloat(product.annual_fee || "0"),
        upfront_commission: product.upfront_commission_percentage,
        trail_commission: product.trail_commission_percentage,
        snapshot_at: new Date().toISOString(),
      });
    }
  }

  // Check for commission conflict
  const recommendedCommission = parseFloat(
    recommendedProduct?.upfront_commission_percentage || "0"
  );
  let hasCommissionConflict = false;
  for (const lender of lenders) {
    for (const product of lender.products) {
      if (
        parseFloat(product.upfront_commission_percentage || "0") <
        recommendedCommission
      ) {
        hasCommissionConflict = true;
        break;
      }
    }
  }

  // Format currency
  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat("en-AU", {
      style: "currency",
      currency: "AUD",
      maximumFractionDigits: 0,
    }).format(amount);

  // Format percentage
  const formatRate = (rate: string) => `${(parseFloat(rate) * 100).toFixed(2)}%`;

  // Build comparison table
  const comparisonRows = lenders
    .flatMap((l) =>
      l.products.map((p) => ({
        lender: l.short_name,
        product: p.product_name,
        rate: formatRate(p.interest_rate),
        comparison: p.comparison_rate ? formatRate(p.comparison_rate) : "N/A",
        fees: formatCurrency(
          parseFloat(p.application_fee || "0") +
            parseFloat(p.annual_fee || "0")
        ),
        features: Object.entries(p.features || {})
          .filter(([, v]) => v === true)
          .map(([k]) => k.replace(/_/g, " "))
          .join(", ") || "Basic",
      }))
    )
    .map(
      (r) =>
        `| ${r.lender} | ${r.product} | ${r.rate} | ${r.comparison} | ${r.fees} | ${r.features} |`
    )
    .join("\n");

  const comparisonMatrix = `
| Lender | Product | Interest Rate | Comparison Rate | Total Fees | Features |
|--------|---------|---------------|-----------------|------------|----------|
${comparisonRows}
`.trim();

  // Executive Summary
  const executiveSummary = `
Based on a comprehensive analysis of ${lenders.length} lenders and ${lenderSnapshots.length} products against the client's specific requirements, **${recommendedLender?.name}** with their **${recommendedProduct?.product_name}** is recommended as being in the client's best interests.

This recommendation is made after careful consideration of the client's stated objectives, financial circumstances, and personal situation in accordance with ASIC Regulatory Guide 273 (RG 273) Best Interests Duty obligations.

**Key Recommendation Factors:**
- Competitive interest rate of ${formatRate(recommendedProduct?.interest_rate || "0")} (comparison rate: ${recommendedProduct?.comparison_rate ? formatRate(recommendedProduct.comparison_rate) : "N/A"})
- Total fees of ${formatCurrency(parseFloat(recommendedProduct?.application_fee || "0") + parseFloat(recommendedProduct?.annual_fee || "0"))}
- Product features align with client's requirements for ${Object.entries(scenario.required_features || {}).filter(([, v]) => v).map(([k]) => k.replace(/_/g, " ")).join(", ") || "standard loan features"}
- Suitable loan-to-value ratio and loan amount range for the client's borrowing needs
`.trim();

  // Goals & Objectives
  const goalsObjectives = `
## Client Goals & Objectives

### Loan Requirements
- **Purpose:** ${scenario.loan_purpose === "owner_occupied" ? "Owner Occupied" : scenario.loan_purpose === "investment" ? "Investment" : "Owner Occupied/Investment"}
- **Target Loan Amount:** ${formatCurrency(scenario.target_loan_amount)}
- **Loan Term:** ${scenario.target_term_years} years
- **Repayment Type:** ${scenario.repayment_preference === "pi" ? "Principal & Interest" : "Interest Only"}

### Required Features
${Object.entries(scenario.required_features || {})
  .filter(([, v]) => v)
  .map(([k]) => `- ${k.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}`)
  .join("\n") || "- No specific features required"}

### Financial Position
- **Income Type:** ${scenario.income_type.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}
- **Gross Annual Income:** ${formatCurrency(scenario.gross_annual_income)}
- **Deposit/Equity:** ${formatCurrency(scenario.deposit_amount || scenario.equity_amount || 0)}
- **Monthly Living Expenses:** ${formatCurrency(scenario.monthly_living_expenses || 0)}
- **Existing Debt (Monthly):** ${formatCurrency(scenario.existing_debt_monthly || 0)}

### Personal Circumstances
- **Residency Status:** ${scenario.residency_status.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}
- **Credit History:** ${scenario.has_credit_issues ? "Issues noted - " + scenario.credit_issue_description : "Clean credit history"}
- **Turnaround Required:** ${scenario.turnaround_urgency?.replace(/\b\w/g, (c) => c.toUpperCase()) || "Standard"}

${scenario.additional_circumstances ? `### Additional Circumstances\n${scenario.additional_circumstances}` : ""}
${scenario.future_changes ? `### Future Changes\n${scenario.future_changes}` : ""}
`.trim();

  // Best Interests Evidence
  const bestInterestsEvidence = `
## Best Interests Duty Evidence

### Why ${recommendedLender?.name} - ${recommendedProduct?.product_name} is Recommended

This product has been selected as being in the client's best interests for the following reasons:

#### 1. Interest Rate & Cost Efficiency
The ${recommendedProduct?.product_name} offers a competitive interest rate of **${formatRate(recommendedProduct?.interest_rate || "0")}** with a comparison rate of **${recommendedProduct?.comparison_rate ? formatRate(recommendedProduct.comparison_rate) : "N/A"}**. When compared against the other ${lenderSnapshots.length - 1} products considered, this represents excellent value for the client's borrowing needs.

#### 2. Feature Alignment
The product includes the following features that align with the client's stated requirements:
${Object.entries(recommendedProduct?.features || {})
  .filter(([, v]) => v)
  .map(([k]) => `- ${k.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}`)
  .join("\n") || "- Standard loan features"}

#### 3. Loan Parameters
- **Loan Amount Range:** ${formatCurrency(recommendedProduct?.min_loan_amount || 0)} - ${formatCurrency(recommendedProduct?.max_loan_amount || 0)}
- **Maximum LVR:** ${recommendedProduct?.max_lvr || "N/A"}%
- **Turnaround Time:** ${recommendedProduct?.typical_turnaround_days || "N/A"} days

The client's requested loan amount of ${formatCurrency(scenario.target_loan_amount)} falls within the acceptable range for this product.

### Why Other Products Were Not Recommended

${lenders
  .filter((l) => l.id !== recommendedLender?.id)
  .map(
    (l) => `
#### ${l.name}
While ${l.name} offers competitive products, they were not selected because:
- Interest rates are higher than the recommended product
- ${l.products.some((p) => Object.values(p.features || {}).filter((v) => v === true).length < Object.entries(scenario.required_features || {}).filter(([, v]) => v === true).length) ? "Some required features are not available" : "Overall value proposition is less favorable"}
- Total cost of lending over the loan term would be higher
`
  )
  .join("\n")}

### Regulatory Compliance Statement

This recommendation has been made in accordance with:
- **ASIC Regulatory Guide 273 (RG 273)** - Best Interests Duty and related obligations
- **National Consumer Credit Protection Act 2009** - Responsible lending obligations
- **Corporations Act 2001** - General obligations

The recommendation is based on the information provided by the client and represents the adviser's professional opinion that this product is in the client's best interests given their stated objectives, financial situation, and needs.
`.trim();

  // Conflict Priority Disclosure
  const conflictDisclosure = hasCommissionConflict
    ? `
## Conflict of Interest Disclosure

### Commission Structure Disclosure

The recommended product (${recommendedLender?.name} - ${recommendedProduct?.product_name}) has the following commission structure:
- **Upfront Commission:** ${recommendedProduct?.upfront_commission_percentage ? formatRate(recommendedProduct.upfront_commission_percentage) : "N/A"}
- **Trail Commission:** ${recommendedProduct?.trail_commission_percentage ? formatRate(recommendedProduct.trail_commission_percentage) : "N/A"}

### Conflict Acknowledgment

It is acknowledged that one or more alternative products considered may have a lower commission structure. However, the recommendation of ${recommendedLender?.name} - ${recommendedProduct?.product_name} is made on the basis that:

1. The product's features and pricing best meet the client's stated objectives
2. The overall cost to the client (interest rate, fees, and total cost of lending) is more favorable
3. The client's specific requirements are better served by this product

The recommendation prioritizes the client's best interests over commission considerations, in compliance with ASIC RG 273 requirements.
`.trim()
    : null;

  // Full Markdown
  const fullMarkdown = `
# Best Interests Duty (BID) Narrative

**Client Reference:** ${scenario.client_reference}
**Generated:** ${new Date().toISOString()}
**Prompt Version:** v1.0.1-mock

---

## Executive Summary

${executiveSummary}

---

${goalsObjectives}

---

## Lender Comparison

${comparisonMatrix}

---

${bestInterestsEvidence}

${conflictDisclosure ? `---\n\n${conflictDisclosure}` : ""}

---

## Audit Trail

- **Lenders Compared:** ${lenders.length}
- **Products Analyzed:** ${lenderSnapshots.length}
- **Policy Documents Referenced:** 0 (Mock Generation)
- **Generation Method:** Mock AI (Testing Mode)
- **Compliance Framework:** ASIC RG 273

*This narrative was generated using mock AI for testing purposes.*
`.trim();

  // Build metrics
  const metrics: GenerationMetrics = {
    total_duration_ms: Date.now() - startTime,
    context_fetch_ms: 0,
    ai_generation_ms: 0,
    parsing_ms: Date.now() - startTime,
    input_tokens: 0,
    output_tokens: 0,
    total_tokens: 0,
    lender_count: lenders.length,
    product_count: lenderSnapshots.length,
    policy_chunks_count: 0,
  };

  console.log("[MOCK-GEN] Generated mock narrative successfully");

  return {
    executive_summary: executiveSummary,
    goals_objectives_markdown: goalsObjectives,
    comparison_matrix_markdown: comparisonMatrix,
    best_interests_evidence: bestInterestsEvidence,
    conflict_priority_disclosure: conflictDisclosure,
    full_markdown: fullMarkdown,
    recommended_lender_id: recommendedLender?.id || null,
    recommended_product_name: recommendedProduct?.product_name || null,
    has_commission_conflict: hasCommissionConflict,
    lender_snapshots: lenderSnapshots,
    rag_sources_used: [] as RAGSource[],
    metrics,
    model_used: "mock",
  };
}
