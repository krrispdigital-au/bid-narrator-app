"use client";

import { useEffect, useState, useCallback } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  getBankHealthStatus,
  syncBank,
  syncAllBanksAction,
  getUnacknowledgedAlerts,
  acknowledgeAlertAction,
  getBankSyncHistory,
  sendAlertNotifications,
} from "@/app/actions/cdr";
import { toast } from "sonner";
import {
  RefreshCw,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  Loader2,
  Bell,
  History,
  TrendingUp,
  TrendingDown,
} from "lucide-react";
import type { CdrBankHealth, CdrSyncLog, CdrRateAlert } from "@/lib/drizzle/schema";
import type { CDRBankConfig } from "@/lib/services/cdr/types";

type BankHealthWithConfig = CdrBankHealth & { bankConfig: CDRBankConfig };

export default function BankHealthPage() {
  const [healthData, setHealthData] = useState<BankHealthWithConfig[]>([]);
  const [alerts, setAlerts] = useState<CdrRateAlert[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [syncingBank, setSyncingBank] = useState<string | null>(null);
  const [syncingAll, setSyncingAll] = useState(false);
  const [selectedBank, setSelectedBank] = useState<string | null>(null);
  const [syncLogs, setSyncLogs] = useState<CdrSyncLog[]>([]);
  const [showLogsDialog, setShowLogsDialog] = useState(false);

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [healthResult, alertsResult] = await Promise.all([
        getBankHealthStatus(),
        getUnacknowledgedAlerts(),
      ]);

      if (healthResult.success) {
        setHealthData(healthResult.data);
      } else {
        toast.error(healthResult.error);
      }

      if (alertsResult.success) {
        setAlerts(alertsResult.data);
      }
    } catch (error) {
      toast.error("Failed to fetch bank health data");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    // Auto-refresh every 5 minutes
    const interval = setInterval(fetchData, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, [fetchData]);

  const handleSyncBank = async (bankId: string) => {
    setSyncingBank(bankId);
    try {
      const result = await syncBank(bankId);
      if (result.success) {
        toast.success(
          `Synced ${result.data.productsFound} products from ${bankId.toUpperCase()}`
        );
        if (result.data.rateChanges.length > 0) {
          toast.warning(`${result.data.rateChanges.length} rate changes detected!`);
        }
        fetchData();
      } else {
        toast.error(result.error);
      }
    } catch (error) {
      toast.error("Sync failed");
    } finally {
      setSyncingBank(null);
    }
  };

  const handleSyncAll = async () => {
    setSyncingAll(true);
    try {
      const result = await syncAllBanksAction();
      if (result.success) {
        const totalProducts = result.data.reduce((sum, r) => sum + r.productsFound, 0);
        const totalChanges = result.data.reduce(
          (sum, r) => sum + r.rateChanges.length,
          0
        );
        toast.success(`Synced ${totalProducts} products from ${result.data.length} banks`);
        if (totalChanges > 0) {
          toast.warning(`${totalChanges} total rate changes detected!`);
        }
        fetchData();
      } else {
        toast.error(result.error);
      }
    } catch (error) {
      toast.error("Sync all failed");
    } finally {
      setSyncingAll(false);
    }
  };

  const handleAcknowledgeAlert = async (alertId: string) => {
    const result = await acknowledgeAlertAction(alertId);
    if (result.success) {
      setAlerts((prev) => prev.filter((a) => a.id !== alertId));
      toast.success("Alert acknowledged");
    } else {
      toast.error(result.error);
    }
  };

  const handleViewLogs = async (bankId: string) => {
    setSelectedBank(bankId);
    setShowLogsDialog(true);
    const result = await getBankSyncHistory(bankId);
    if (result.success) {
      setSyncLogs(result.data);
    }
  };

  const handleSendNotifications = async () => {
    const result = await sendAlertNotifications();
    if (result.success) {
      toast.success(`Sent ${result.data.sent} notifications`);
    } else {
      toast.error(result.error);
    }
  };

  const formatTimestamp = (date: Date | null) => {
    if (!date) return "Never";
    return new Date(date).toLocaleString("en-AU", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  };

  const getHealthIndicator = (health: BankHealthWithConfig) => {
    if (health.is_healthy) {
      return (
        <div className="flex items-center gap-2">
          <span className="relative flex h-3 w-3">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-3 w-3 bg-green-500"></span>
          </span>
          <span className="text-green-600 text-sm font-medium">Healthy</span>
        </div>
      );
    }

    if (health.consecutive_failures > 3) {
      return (
        <div className="flex items-center gap-2">
          <XCircle className="h-4 w-4 text-red-500" />
          <span className="text-red-600 text-sm font-medium">Critical</span>
        </div>
      );
    }

    return (
      <div className="flex items-center gap-2">
        <AlertTriangle className="h-4 w-4 text-yellow-500" />
        <span className="text-yellow-600 text-sm font-medium">Degraded</span>
      </div>
    );
  };

  const bankAlertCount = (bankId: string) =>
    alerts.filter((a) => a.bank === bankId).length;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold">Bank Health Dashboard</h2>
          <p className="text-muted-foreground">
            CDR API connectivity and data recency monitoring
          </p>
        </div>
        <div className="flex gap-2">
          {alerts.length > 0 && (
            <Button variant="outline" onClick={handleSendNotifications}>
              <Bell className="h-4 w-4 mr-2" />
              Send Alerts ({alerts.length})
            </Button>
          )}
          <Button onClick={handleSyncAll} disabled={syncingAll}>
            {syncingAll ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4 mr-2" />
            )}
            Sync All Banks
          </Button>
        </div>
      </div>

      {/* Alerts Banner */}
      {alerts.length > 0 && (
        <Card className="border-yellow-500 bg-yellow-50 dark:bg-yellow-950/20">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-yellow-600" />
              Rate Change Alerts ({alerts.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {alerts.slice(0, 5).map((alert) => (
                <div
                  key={alert.id}
                  className="flex items-center justify-between bg-white dark:bg-gray-900 rounded-lg p-3"
                >
                  <div className="flex items-center gap-3">
                    {parseFloat(String(alert.change_percentage || 0)) > 0 ? (
                      <TrendingUp className="h-4 w-4 text-red-500" />
                    ) : (
                      <TrendingDown className="h-4 w-4 text-green-500" />
                    )}
                    <div>
                      <p className="font-medium text-sm">
                        {alert.product_name} - {alert.field_changed}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {alert.old_value} → {alert.new_value} (
                        {parseFloat(String(alert.change_percentage || 0)) > 0 ? "+" : ""}
                        {parseFloat(String(alert.change_percentage || 0)).toFixed(4)}%)
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleAcknowledgeAlert(alert.id)}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
              {alerts.length > 5 && (
                <p className="text-sm text-muted-foreground text-center">
                  +{alerts.length - 5} more alerts
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Bank Health Cards */}
      <div className="grid gap-4 md:grid-cols-2">
        {healthData.map((health) => (
          <Card key={health.bank}>
            <CardHeader className="pb-2">
              <div className="flex justify-between items-start">
                <div>
                  <CardTitle className="text-lg">
                    {health.bankConfig?.name || health.bank}
                  </CardTitle>
                  <CardDescription>
                    {health.bankConfig?.shortName || health.bank.toUpperCase()}
                  </CardDescription>
                </div>
                {getHealthIndicator(health)}
              </div>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {/* Stats Grid */}
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-muted-foreground">Last Sync</p>
                    <p className="font-medium">
                      {formatTimestamp(health.last_successful_sync)}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Products</p>
                    <p className="font-medium">{health.products_count || 0}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">API Version</p>
                    <p className="font-medium">
                      v{health.current_api_version || "?"}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Avg Response</p>
                    <p className="font-medium">
                      {health.avg_response_time_ms
                        ? `${health.avg_response_time_ms}ms`
                        : "-"}
                    </p>
                  </div>
                </div>

                {/* Data Recency - RG 209 Compliance */}
                <div className="rounded-lg bg-muted/50 p-3">
                  <div className="flex items-center gap-2 text-sm">
                    <Clock className="h-4 w-4 text-muted-foreground" />
                    <span className="text-muted-foreground">Data Recency:</span>
                    <span className="font-medium">
                      {health.last_successful_sync
                        ? `${Math.floor(
                            (Date.now() -
                              new Date(health.last_successful_sync).getTime()) /
                              (1000 * 60 * 60)
                          )}h ago`
                        : "No data"}
                    </span>
                  </div>
                  {health.last_rate_change && (
                    <p className="text-xs text-muted-foreground mt-1">
                      Last rate change: {formatTimestamp(health.last_rate_change)}
                    </p>
                  )}
                </div>

                {/* Alert Badge */}
                {bankAlertCount(health.bank) > 0 && (
                  <Badge variant="destructive" className="w-full justify-center">
                    {bankAlertCount(health.bank)} unacknowledged alerts
                  </Badge>
                )}

                {/* Actions */}
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    onClick={() => handleSyncBank(health.bank)}
                    disabled={syncingBank === health.bank}
                  >
                    {syncingBank === health.bank ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <RefreshCw className="h-4 w-4 mr-2" />
                    )}
                    Sync Now
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleViewLogs(health.bank)}
                  >
                    <History className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Sync Logs Dialog */}
      <Dialog open={showLogsDialog} onOpenChange={setShowLogsDialog}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              Sync History - {selectedBank?.toUpperCase()}
            </DialogTitle>
            <DialogDescription>
              Recent CDR API synchronization attempts
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-96 overflow-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Time</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Version</TableHead>
                  <TableHead>Products</TableHead>
                  <TableHead>Duration</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {syncLogs.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="text-sm">
                      {formatTimestamp(log.sync_started_at)}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          log.status === "success"
                            ? "default"
                            : log.status === "partial"
                            ? "secondary"
                            : "destructive"
                        }
                      >
                        {log.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      v{log.actual_version || log.requested_version}
                    </TableCell>
                    <TableCell>
                      {log.products_fetched} fetched
                      {(log.products_created ?? 0) > 0 && `, ${log.products_created} new`}
                      {(log.products_updated ?? 0) > 0 && `, ${log.products_updated} updated`}
                    </TableCell>
                    <TableCell>
                      {log.sync_completed_at && log.sync_started_at
                        ? `${Math.round(
                            (new Date(log.sync_completed_at).getTime() -
                              new Date(log.sync_started_at).getTime()) /
                              1000
                          )}s`
                        : "-"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </DialogContent>
      </Dialog>

      {/* RG 209 Compliance Footer */}
      <Card className="bg-muted/30">
        <CardContent className="pt-4">
          <p className="text-xs text-muted-foreground text-center">
            Data sourced via Consumer Data Right (CDR) API. Last full sync:{" "}
            {formatTimestamp(
              healthData
                .filter((h) => h.last_successful_sync)
                .sort(
                  (a, b) =>
                    new Date(b.last_successful_sync!).getTime() -
                    new Date(a.last_successful_sync!).getTime()
                )[0]?.last_successful_sync || null
            )}
            . ASIC RG 209 requires "reasonable steps" to verify data currency.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
