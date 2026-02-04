"use server";

import { requireAdminAccess, getCurrentUserId } from "@/lib/auth";
import { revalidatePath } from "next/cache";
import {
  syncBankProducts,
  syncAllBanks,
  getAllBankHealth,
  getBankSyncLogs,
  getPendingAlerts,
  markAlertsSent,
  acknowledgeAlert,
  getSupportedBanks,
  CDR_BANKS,
  syncBankPolicies,
  syncAllBankPolicies,
  getActiveCdrPolicies,
  getBankCdrPolicies,
  verifyPolicyUrls,
} from "@/lib/services/cdr";
import { db } from "@/lib/drizzle/db";
import { cdrRateAlerts } from "@/lib/drizzle/schema";
import { eq, desc, and } from "drizzle-orm";
import type { CDRSyncResult, CDRBankConfig } from "@/lib/services/cdr/types";
import type { CdrBankHealth, CdrSyncLog, CdrRateAlert, CdrPolicy } from "@/lib/drizzle/schema";

// ================================================================
// RESPONSE TYPES
// ================================================================

type ActionResult<T> =
  | { success: true; data: T }
  | { success: false; error: string };

// ================================================================
// SYNC ACTIONS
// ================================================================

/**
 * Sync a single bank's products from CDR
 */
export async function syncBank(bankId: string): Promise<ActionResult<CDRSyncResult>> {
  try {
    await requireAdminAccess();

    const result = await syncBankProducts(bankId);

    revalidatePath("/bid/admin/bank-health");
    revalidatePath("/bid/admin/products");

    return { success: true, data: result };
  } catch (error) {
    console.error(`[CDR-ACTION] Failed to sync bank ${bankId}:`, error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to sync bank",
    };
  }
}

/**
 * Sync all supported banks
 */
export async function syncAllBanksAction(): Promise<ActionResult<CDRSyncResult[]>> {
  try {
    await requireAdminAccess();

    const results = await syncAllBanks();

    revalidatePath("/bid/admin/bank-health");
    revalidatePath("/bid/admin/products");

    return { success: true, data: results };
  } catch (error) {
    console.error("[CDR-ACTION] Failed to sync all banks:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to sync banks",
    };
  }
}

// ================================================================
// HEALTH MONITORING ACTIONS
// ================================================================

/**
 * Get health status for all banks
 */
export async function getBankHealthStatus(): Promise<
  ActionResult<(CdrBankHealth & { bankConfig: CDRBankConfig })[]>
> {
  try {
    await requireAdminAccess();

    const healthRecords = await getAllBankHealth();

    // Enrich with bank config
    const enrichedRecords = healthRecords.map((record) => ({
      ...record,
      bankConfig: CDR_BANKS[record.bank],
    }));

    // Add missing banks (no health record yet)
    const supportedBanks = getSupportedBanks();
    for (const bankId of supportedBanks) {
      if (!healthRecords.find((r) => r.bank === bankId)) {
        enrichedRecords.push({
          id: `pending-${bankId}`,
          bank: bankId as any,
          is_healthy: false,
          last_successful_sync: null,
          last_sync_attempt: null,
          consecutive_failures: 0,
          current_api_version: null,
          products_count: 0,
          last_rate_change: null,
          avg_response_time_ms: null,
          updated_at: new Date(),
          bankConfig: CDR_BANKS[bankId],
        });
      }
    }

    return { success: true, data: enrichedRecords };
  } catch (error) {
    console.error("[CDR-ACTION] Failed to get bank health:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to get bank health",
    };
  }
}

/**
 * Get sync logs for a specific bank
 */
export async function getBankSyncHistory(
  bankId: string,
  limit = 10
): Promise<ActionResult<CdrSyncLog[]>> {
  try {
    await requireAdminAccess();

    const logs = await getBankSyncLogs(bankId, limit);

    return { success: true, data: logs };
  } catch (error) {
    console.error(`[CDR-ACTION] Failed to get sync logs for ${bankId}:`, error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to get sync logs",
    };
  }
}

// ================================================================
// ALERT ACTIONS
// ================================================================

/**
 * Get all unacknowledged rate alerts
 */
export async function getUnacknowledgedAlerts(): Promise<ActionResult<CdrRateAlert[]>> {
  try {
    await requireAdminAccess();

    const alerts = await db
      .select()
      .from(cdrRateAlerts)
      .where(eq(cdrRateAlerts.acknowledged, false))
      .orderBy(desc(cdrRateAlerts.created_at))
      .limit(50);

    return { success: true, data: alerts };
  } catch (error) {
    console.error("[CDR-ACTION] Failed to get alerts:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to get alerts",
    };
  }
}

/**
 * Acknowledge a rate change alert
 */
export async function acknowledgeAlertAction(
  alertId: string
): Promise<ActionResult<void>> {
  try {
    await requireAdminAccess();
    const userId = await getCurrentUserId();

    if (!userId) {
      return { success: false, error: "Unauthorized" };
    }

    await acknowledgeAlert(alertId, userId);

    revalidatePath("/bid/admin/bank-health");

    return { success: true, data: undefined };
  } catch (error) {
    console.error(`[CDR-ACTION] Failed to acknowledge alert ${alertId}:`, error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to acknowledge alert",
    };
  }
}

/**
 * Acknowledge all alerts for a bank
 */
export async function acknowledgeAllBankAlerts(
  bankId: string
): Promise<ActionResult<number>> {
  try {
    await requireAdminAccess();
    const userId = await getCurrentUserId();

    if (!userId) {
      return { success: false, error: "Unauthorized" };
    }

    const alerts = await db
      .select()
      .from(cdrRateAlerts)
      .where(
        and(
          eq(cdrRateAlerts.bank, bankId as any),
          eq(cdrRateAlerts.acknowledged, false)
        )
      );

    for (const alert of alerts) {
      await acknowledgeAlert(alert.id, userId);
    }

    revalidatePath("/bid/admin/bank-health");

    return { success: true, data: alerts.length };
  } catch (error) {
    console.error(`[CDR-ACTION] Failed to acknowledge alerts for ${bankId}:`, error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to acknowledge alerts",
    };
  }
}

// ================================================================
// NOTIFICATION ACTIONS
// ================================================================

/**
 * Send pending alert notifications via email
 * Uses Resend API
 */
export async function sendAlertNotifications(): Promise<
  ActionResult<{ sent: number; failed: number }>
> {
  try {
    await requireAdminAccess();

    const pendingAlerts = await getPendingAlerts();

    if (pendingAlerts.length === 0) {
      return { success: true, data: { sent: 0, failed: 0 } };
    }

    // Group alerts by bank for summary email
    const alertsByBank = pendingAlerts.reduce(
      (acc, alert) => {
        if (!acc[alert.bank]) {
          acc[alert.bank] = [];
        }
        acc[alert.bank].push(alert);
        return acc;
      },
      {} as Record<string, typeof pendingAlerts>
    );

    let sent = 0;
    let failed = 0;

    // Check if Resend API key is configured
    const resendApiKey = process.env.RESEND_API_KEY;
    const alertEmail = process.env.CDR_ALERT_EMAIL || process.env.ADMIN_EMAIL;

    if (!resendApiKey || !alertEmail) {
      console.warn("[CDR-ALERT] Resend API key or alert email not configured");
      // Mark as sent anyway to prevent repeated attempts
      await markAlertsSent(pendingAlerts.map((a) => a.id));
      return { success: true, data: { sent: 0, failed: 0 } };
    }

    // Send email for each bank's alerts
    for (const [bank, alerts] of Object.entries(alertsByBank)) {
      try {
        const bankConfig = CDR_BANKS[bank];
        const bankName = bankConfig?.name || bank;

        const response = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendApiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: "BID Narrator <alerts@yourdomain.com>",
            to: alertEmail,
            subject: `[CDR Alert] Rate Changes Detected: ${bankName}`,
            html: generateAlertEmailHtml(bankName, alerts),
          }),
        });

        if (response.ok) {
          await markAlertsSent(alerts.map((a) => a.id));
          sent += alerts.length;
          console.log(`[CDR-ALERT] Sent ${alerts.length} alerts for ${bank}`);
        } else {
          failed += alerts.length;
          console.error(`[CDR-ALERT] Failed to send email for ${bank}:`, await response.text());
        }
      } catch (emailError) {
        failed += alerts.length;
        console.error(`[CDR-ALERT] Email error for ${bank}:`, emailError);
      }
    }

    return { success: true, data: { sent, failed } };
  } catch (error) {
    console.error("[CDR-ACTION] Failed to send alert notifications:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to send notifications",
    };
  }
}

/**
 * Generate HTML email content for rate alerts
 */
function generateAlertEmailHtml(
  bankName: string,
  alerts: CdrRateAlert[]
): string {
  const rateAlerts = alerts.filter((a) => a.change_type === "rate");
  const feeAlerts = alerts.filter((a) => a.change_type === "fee");

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .header { background: #1e40af; color: white; padding: 20px; }
        .content { padding: 20px; }
        table { width: 100%; border-collapse: collapse; margin: 20px 0; }
        th, td { padding: 12px; text-align: left; border-bottom: 1px solid #ddd; }
        th { background: #f3f4f6; }
        .increase { color: #dc2626; }
        .decrease { color: #16a34a; }
        .footer { background: #f3f4f6; padding: 20px; font-size: 12px; color: #666; }
      </style>
    </head>
    <body>
      <div class="header">
        <h1>CDR Rate Change Alert</h1>
        <p>${bankName}</p>
      </div>
      <div class="content">
        <p>The following rate/fee changes have been detected via CDR API:</p>

        ${rateAlerts.length > 0 ? `
          <h2>Interest Rate Changes</h2>
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th>Field</th>
                <th>Old Rate</th>
                <th>New Rate</th>
                <th>Change</th>
              </tr>
            </thead>
            <tbody>
              ${rateAlerts.map((alert) => {
                const change = alert.change_percentage
                  ? parseFloat(String(alert.change_percentage))
                  : 0;
                const changeClass = change > 0 ? "increase" : "decrease";
                return `
                  <tr>
                    <td>${alert.product_name}</td>
                    <td>${alert.field_changed}</td>
                    <td>${alert.old_value || "-"}%</td>
                    <td>${alert.new_value}%</td>
                    <td class="${changeClass}">${change > 0 ? "+" : ""}${change.toFixed(4)}%</td>
                  </tr>
                `;
              }).join("")}
            </tbody>
          </table>
        ` : ""}

        ${feeAlerts.length > 0 ? `
          <h2>Fee Changes</h2>
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th>Fee Type</th>
                <th>Old Amount</th>
                <th>New Amount</th>
                <th>Change</th>
              </tr>
            </thead>
            <tbody>
              ${feeAlerts.map((alert) => {
                const change = alert.change_percentage
                  ? parseFloat(String(alert.change_percentage))
                  : 0;
                const changeClass = change > 0 ? "increase" : "decrease";
                return `
                  <tr>
                    <td>${alert.product_name}</td>
                    <td>${alert.field_changed}</td>
                    <td>$${alert.old_value || "0"}</td>
                    <td>$${alert.new_value}</td>
                    <td class="${changeClass}">${change > 0 ? "+" : ""}${change.toFixed(2)}%</td>
                  </tr>
                `;
              }).join("")}
            </tbody>
          </table>
        ` : ""}

        <p>Please review these changes in the <a href="${process.env.NEXT_PUBLIC_APP_URL}/bid/admin/bank-health">Bank Health Dashboard</a>.</p>
      </div>
      <div class="footer">
        <p>This is an automated alert from BID Narrator CDR Integration.</p>
        <p>Data sourced via Consumer Data Right (CDR) API.</p>
      </div>
    </body>
    </html>
  `;
}

// ================================================================
// POLICY SYNC ACTIONS
// ================================================================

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
 * Sync policies for a single bank from CDR
 */
export async function syncBankPoliciesAction(
  bankId: string
): Promise<ActionResult<PolicySyncResult>> {
  try {
    await requireAdminAccess();

    const result = await syncBankPolicies(bankId);

    revalidatePath("/bid/admin/policies");

    return { success: true, data: result };
  } catch (error) {
    console.error(`[CDR-ACTION] Failed to sync policies for ${bankId}:`, error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to sync policies",
    };
  }
}

/**
 * Sync policies for all supported banks
 */
export async function syncAllBankPoliciesAction(): Promise<
  ActionResult<PolicySyncResult[]>
> {
  try {
    await requireAdminAccess();

    const results = await syncAllBankPolicies();

    revalidatePath("/bid/admin/policies");

    return { success: true, data: results };
  } catch (error) {
    console.error("[CDR-ACTION] Failed to sync all bank policies:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to sync policies",
    };
  }
}

/**
 * Get all active CDR policies
 */
export async function getCdrPoliciesAction(): Promise<
  ActionResult<(CdrPolicy & { bankConfig: CDRBankConfig })[]>
> {
  try {
    await requireAdminAccess();

    const policies = await getActiveCdrPolicies();

    // Enrich with bank config
    const enrichedPolicies = policies.map((policy) => ({
      ...policy,
      bankConfig: CDR_BANKS[policy.bank],
    }));

    return { success: true, data: enrichedPolicies };
  } catch (error) {
    console.error("[CDR-ACTION] Failed to get CDR policies:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to get policies",
    };
  }
}

/**
 * Get CDR policies for a specific bank
 */
export async function getBankCdrPoliciesAction(
  bankId: string
): Promise<ActionResult<CdrPolicy[]>> {
  try {
    await requireAdminAccess();

    const policies = await getBankCdrPolicies(bankId);

    return { success: true, data: policies };
  } catch (error) {
    console.error(`[CDR-ACTION] Failed to get policies for ${bankId}:`, error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to get policies",
    };
  }
}

/**
 * Verify policy URLs are still accessible
 */
export async function verifyPolicyUrlsAction(
  bankId?: string
): Promise<ActionResult<{ verified: number; broken: number }>> {
  try {
    await requireAdminAccess();

    const result = await verifyPolicyUrls(bankId);

    return { success: true, data: result };
  } catch (error) {
    console.error("[CDR-ACTION] Failed to verify policy URLs:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to verify URLs",
    };
  }
}
