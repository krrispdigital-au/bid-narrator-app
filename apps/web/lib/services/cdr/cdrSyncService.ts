/**
 * CDR Sync Service
 * Handles synchronization of CDR data with local database
 * Implements change detection and alerting
 */

import { db } from "@/lib/drizzle/db";
import {
  lenders,
  lenderProducts,
  cdrSyncLogs,
  cdrBankHealth,
  cdrRateAlerts,
  type Lender,
  type LenderProduct,
  type CdrBank,
  type CdrSyncStatus,
} from "@/lib/drizzle/schema";
import { eq, and, desc } from "drizzle-orm";
import {
  fetchResidentialMortgages,
  mapCDRProductToSchema,
  getSupportedBanks,
  getBankConfig,
} from "./cdrService";
import { CDR_BANKS, type MappedCDRProduct, type CDRSyncResult } from "./types";

// Rate change threshold (0.01% = 0.0001 as decimal)
const RATE_CHANGE_THRESHOLD = 0.0001;

// Fee change threshold ($0.01)
const FEE_CHANGE_THRESHOLD = 0.01;

interface RateChange {
  productName: string;
  productId: string | null;
  field: string;
  oldValue: string | null;
  newValue: string;
  changePercentage: number | null;
}

/**
 * Detect changes between old and new product data
 */
function detectChanges(
  oldProduct: LenderProduct | null,
  newProduct: MappedCDRProduct
): RateChange[] {
  const changes: RateChange[] = [];

  if (!oldProduct) {
    // New product, no changes to detect
    return changes;
  }

  // Check interest rate change
  const oldRate = parseFloat(String(oldProduct.interest_rate));
  const newRate = parseFloat(newProduct.interestRate);
  const rateDiff = Math.abs(newRate - oldRate);

  if (rateDiff > RATE_CHANGE_THRESHOLD) {
    const changePercentage = oldRate > 0 ? ((newRate - oldRate) / oldRate) * 100 : null;
    changes.push({
      productName: newProduct.productName,
      productId: oldProduct.id,
      field: "interest_rate",
      oldValue: String(oldProduct.interest_rate),
      newValue: newProduct.interestRate,
      changePercentage,
    });
  }

  // Check comparison rate change
  if (oldProduct.comparison_rate && newProduct.comparisonRate) {
    const oldCompRate = parseFloat(String(oldProduct.comparison_rate));
    const newCompRate = parseFloat(newProduct.comparisonRate);
    const compRateDiff = Math.abs(newCompRate - oldCompRate);

    if (compRateDiff > RATE_CHANGE_THRESHOLD) {
      const changePercentage =
        oldCompRate > 0 ? ((newCompRate - oldCompRate) / oldCompRate) * 100 : null;
      changes.push({
        productName: newProduct.productName,
        productId: oldProduct.id,
        field: "comparison_rate",
        oldValue: String(oldProduct.comparison_rate),
        newValue: newProduct.comparisonRate,
        changePercentage,
      });
    }
  }

  // Check fee changes
  const feeFields: Array<{
    field: keyof LenderProduct;
    newField: keyof MappedCDRProduct;
    name: string;
  }> = [
    { field: "application_fee", newField: "applicationFee", name: "Application Fee" },
    { field: "annual_fee", newField: "annualFee", name: "Annual Fee" },
    { field: "monthly_fee", newField: "monthlyFee", name: "Monthly Fee" },
    { field: "discharge_fee", newField: "dischargeFee", name: "Discharge Fee" },
  ];

  for (const { field, newField, name } of feeFields) {
    const oldFee = parseFloat(String(oldProduct[field] || "0"));
    const newFee = parseFloat(String(newProduct[newField] || "0"));
    const feeDiff = Math.abs(newFee - oldFee);

    if (feeDiff > FEE_CHANGE_THRESHOLD) {
      const changePercentage = oldFee > 0 ? ((newFee - oldFee) / oldFee) * 100 : null;
      changes.push({
        productName: newProduct.productName,
        productId: oldProduct.id,
        field: name.toLowerCase().replace(/ /g, "_"),
        oldValue: String(oldProduct[field]),
        newValue: String(newProduct[newField]),
        changePercentage,
      });
    }
  }

  return changes;
}

/**
 * Get or create lender for a bank
 */
async function getOrCreateLender(bankId: string): Promise<Lender> {
  const bankConfig = getBankConfig(bankId);
  if (!bankConfig) {
    throw new Error(`Unknown bank: ${bankId}`);
  }

  // Check if lender exists
  const [existingLender] = await db
    .select()
    .from(lenders)
    .where(eq(lenders.short_name, bankConfig.shortName));

  if (existingLender) {
    return existingLender;
  }

  // Create new lender
  const [newLender] = await db
    .insert(lenders)
    .values({
      name: bankConfig.name,
      short_name: bankConfig.shortName,
      is_active: true,
    })
    .returning();

  return newLender;
}

/**
 * Update or create product from CDR data
 */
async function upsertProduct(
  lenderId: string,
  mappedProduct: MappedCDRProduct,
  existingProducts: Map<string, LenderProduct>
): Promise<{ created: boolean; updated: boolean; changes: RateChange[] }> {
  // Find existing product by name (since we don't store external IDs)
  const existingProduct = Array.from(existingProducts.values()).find(
    (p) => p.product_name === mappedProduct.productName
  );

  const changes = detectChanges(existingProduct || null, mappedProduct);

  if (existingProduct) {
    // Update existing product
    await db
      .update(lenderProducts)
      .set({
        interest_rate: mappedProduct.interestRate,
        comparison_rate: mappedProduct.comparisonRate,
        application_fee: mappedProduct.applicationFee,
        annual_fee: mappedProduct.annualFee,
        monthly_fee: mappedProduct.monthlyFee,
        discharge_fee: mappedProduct.dischargeFee,
        min_loan_amount: mappedProduct.minLoanAmount,
        max_loan_amount: mappedProduct.maxLoanAmount,
        repayment_type: mappedProduct.repaymentType,
        loan_purpose: mappedProduct.loanPurpose,
        rate_type: mappedProduct.rateType,
        features: mappedProduct.features,
        updated_at: new Date(),
      })
      .where(eq(lenderProducts.id, existingProduct.id));

    return { created: false, updated: changes.length > 0, changes };
  } else {
    // Create new product
    await db.insert(lenderProducts).values({
      lender_id: lenderId,
      product_name: mappedProduct.productName,
      interest_rate: mappedProduct.interestRate,
      comparison_rate: mappedProduct.comparisonRate,
      application_fee: mappedProduct.applicationFee,
      annual_fee: mappedProduct.annualFee,
      monthly_fee: mappedProduct.monthlyFee,
      discharge_fee: mappedProduct.dischargeFee,
      min_loan_amount: mappedProduct.minLoanAmount,
      max_loan_amount: mappedProduct.maxLoanAmount,
      repayment_type: mappedProduct.repaymentType,
      loan_purpose: mappedProduct.loanPurpose,
      rate_type: mappedProduct.rateType,
      features: mappedProduct.features,
      is_active: true,
    });

    return { created: true, updated: false, changes: [] };
  }
}

/**
 * Record rate change alerts
 */
async function recordRateAlerts(
  bankId: string,
  changes: RateChange[]
): Promise<void> {
  if (changes.length === 0) return;

  await db.insert(cdrRateAlerts).values(
    changes.map((change) => ({
      bank: bankId as CdrBank,
      product_id: change.productId || undefined,
      product_name: change.productName,
      change_type: change.field.includes("rate") ? "rate" : "fee",
      field_changed: change.field,
      old_value: change.oldValue,
      new_value: change.newValue,
      change_percentage: change.changePercentage
        ? String(change.changePercentage)
        : null,
      alert_sent: false,
    }))
  );
}

/**
 * Update bank health status
 */
async function updateBankHealth(
  bankId: string,
  success: boolean,
  productsCount: number,
  hasRateChanges: boolean,
  responseTimeMs: number,
  apiVersion: string | null
): Promise<void> {
  // Get existing health record
  const [existing] = await db
    .select()
    .from(cdrBankHealth)
    .where(eq(cdrBankHealth.bank, bankId as CdrBank));

  const now = new Date();

  if (existing) {
    await db
      .update(cdrBankHealth)
      .set({
        is_healthy: success,
        last_sync_attempt: now,
        last_successful_sync: success ? now : existing.last_successful_sync,
        consecutive_failures: success ? 0 : existing.consecutive_failures + 1,
        current_api_version: apiVersion || existing.current_api_version,
        products_count: success ? productsCount : existing.products_count,
        last_rate_change: hasRateChanges ? now : existing.last_rate_change,
        avg_response_time_ms: responseTimeMs,
        updated_at: now,
      })
      .where(eq(cdrBankHealth.id, existing.id));
  } else {
    await db.insert(cdrBankHealth).values({
      bank: bankId as CdrBank,
      is_healthy: success,
      last_sync_attempt: now,
      last_successful_sync: success ? now : null,
      consecutive_failures: success ? 0 : 1,
      current_api_version: apiVersion,
      products_count: productsCount,
      last_rate_change: hasRateChanges ? now : null,
      avg_response_time_ms: responseTimeMs,
    });
  }
}

/**
 * Log sync attempt
 */
async function logSyncAttempt(
  bankId: string,
  result: CDRSyncResult,
  responseHeaders: Record<string, string> | null
): Promise<void> {
  const status: CdrSyncStatus = result.success
    ? "success"
    : result.versionInfo.maxSupported
    ? "version_mismatch"
    : "failed";

  await db.insert(cdrSyncLogs).values({
    bank: bankId as CdrBank,
    sync_started_at: new Date(Date.now() - result.duration),
    sync_completed_at: new Date(),
    status,
    requested_version: result.versionInfo.requestedVersion,
    actual_version: result.versionInfo.actualVersion,
    min_supported_version: result.versionInfo.minSupported,
    max_supported_version: result.versionInfo.maxSupported,
    products_fetched: result.productsFound,
    products_created: result.productsCreated,
    products_updated: result.productsUpdated,
    error_code: result.error ? "SYNC_ERROR" : null,
    error_message: result.error,
    response_headers: responseHeaders,
  });
}

/**
 * Sync a single bank's products
 */
export async function syncBankProducts(bankId: string): Promise<CDRSyncResult> {
  const startTime = Date.now();
  let responseHeaders: Record<string, string> | null = null;

  try {
    console.log(`[CDR-SYNC] Starting sync for ${bankId}`);

    // Fetch products from CDR API
    const {
      products,
      versionInfo,
      responseHeaders: headers,
    } = await fetchResidentialMortgages(bankId);
    responseHeaders = headers;

    // Get or create lender
    const lender = await getOrCreateLender(bankId);

    // Get existing products for this lender
    const existingProductsList = await db
      .select()
      .from(lenderProducts)
      .where(eq(lenderProducts.lender_id, lender.id));

    const existingProducts = new Map(
      existingProductsList.map((p) => [p.product_name, p])
    );

    // Process each product
    let created = 0;
    let updated = 0;
    const allChanges: RateChange[] = [];

    for (const product of products) {
      const mappedProduct = mapCDRProductToSchema(
        product,
        bankId,
        versionInfo.actualVersion || "3"
      );

      const result = await upsertProduct(lender.id, mappedProduct, existingProducts);

      if (result.created) created++;
      if (result.updated) updated++;
      allChanges.push(...result.changes);
    }

    // Record rate alerts if any changes
    await recordRateAlerts(bankId, allChanges);

    // Update bank health
    await updateBankHealth(
      bankId,
      true,
      products.length,
      allChanges.length > 0,
      Date.now() - startTime,
      versionInfo.actualVersion
    );

    const syncResult: CDRSyncResult = {
      bank: bankId,
      success: true,
      productsFound: products.length,
      productsCreated: created,
      productsUpdated: updated,
      rateChanges: allChanges.map((c) => ({
        productName: c.productName,
        field: c.field,
        oldValue: c.oldValue,
        newValue: c.newValue,
        changePercentage: c.changePercentage,
      })),
      versionInfo,
      duration: Date.now() - startTime,
    };

    // Log the sync
    await logSyncAttempt(bankId, syncResult, responseHeaders);

    console.log(
      `[CDR-SYNC] Completed sync for ${bankId}: ${products.length} products, ${created} created, ${updated} updated, ${allChanges.length} changes`
    );

    return syncResult;
  } catch (error) {
    console.error(`[CDR-SYNC] Failed to sync ${bankId}:`, error);

    const errorResult: CDRSyncResult = {
      bank: bankId,
      success: false,
      productsFound: 0,
      productsCreated: 0,
      productsUpdated: 0,
      rateChanges: [],
      versionInfo: {
        requestedVersion: "3",
        actualVersion: null,
        minSupported: null,
        maxSupported: null,
      },
      duration: Date.now() - startTime,
      error: error instanceof Error ? error.message : "Unknown error",
    };

    // Update bank health to unhealthy
    await updateBankHealth(
      bankId,
      false,
      0,
      false,
      Date.now() - startTime,
      null
    );

    // Log failed sync
    await logSyncAttempt(bankId, errorResult, responseHeaders);

    return errorResult;
  }
}

/**
 * Sync all supported banks
 */
export async function syncAllBanks(): Promise<CDRSyncResult[]> {
  const banks = getSupportedBanks();
  const results: CDRSyncResult[] = [];

  for (const bankId of banks) {
    const result = await syncBankProducts(bankId);
    results.push(result);

    // Add small delay between banks to avoid rate limiting
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }

  return results;
}

/**
 * Get pending rate alerts (not yet sent)
 */
export async function getPendingAlerts() {
  return db
    .select()
    .from(cdrRateAlerts)
    .where(eq(cdrRateAlerts.alert_sent, false))
    .orderBy(desc(cdrRateAlerts.created_at));
}

/**
 * Mark alerts as sent
 */
export async function markAlertsSent(alertIds: string[]): Promise<void> {
  for (const id of alertIds) {
    await db
      .update(cdrRateAlerts)
      .set({
        alert_sent: true,
        alert_sent_at: new Date(),
      })
      .where(eq(cdrRateAlerts.id, id));
  }
}

/**
 * Acknowledge an alert
 */
export async function acknowledgeAlert(
  alertId: string,
  userId: string
): Promise<void> {
  await db
    .update(cdrRateAlerts)
    .set({
      acknowledged: true,
      acknowledged_by: userId,
      acknowledged_at: new Date(),
    })
    .where(eq(cdrRateAlerts.id, alertId));
}

/**
 * Get bank health status for all banks
 */
export async function getAllBankHealth() {
  return db.select().from(cdrBankHealth).orderBy(cdrBankHealth.bank);
}

/**
 * Get sync logs for a bank
 */
export async function getBankSyncLogs(bankId: string, limit = 10) {
  return db
    .select()
    .from(cdrSyncLogs)
    .where(eq(cdrSyncLogs.bank, bankId as CdrBank))
    .orderBy(desc(cdrSyncLogs.sync_started_at))
    .limit(limit);
}
