"use client";

import * as React from "react";
import { Download, FileSpreadsheet, RefreshCw } from "lucide-react";
import { apiFetch, formatCurrency } from "@/lib/client-api";
import type { DashboardMetrics, User } from "@/lib/types";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export function ReportsView({ user }: { user: User }) {
  const today = new Date().toISOString().slice(0, 10);
  const [startDate, setStartDate] = React.useState(today);
  const [endDate, setEndDate] = React.useState(today);
  const [metrics, setMetrics] = React.useState<DashboardMetrics | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const loadMetrics = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<DashboardMetrics>("/reports/dashboard?days=30");
      setMetrics(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load summary");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadMetrics();
  }, [loadMetrics]);

  const invalidRange = Boolean(startDate && endDate && startDate > endDate);
  const downloadHref = `/api/proxy/reports/daily-sales?start_date=${encodeURIComponent(
    startDate
  )}&end_date=${encodeURIComponent(endDate)}`;

  return (
    <AppShell
      user={user}
      title="Sales Reports"
      description="Export sanitized .xlsx daily sales and batch line-item reports (Admin only)"
      actions={
        <Button
          variant="outline"
          size="sm"
          onClick={loadMetrics}
          disabled={loading}
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      }
    >
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-4">
        <Card>
          <CardContent className="pt-5">
            <p className="text-sm text-slate-500">Today&apos;s Gross Sales</p>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {metrics ? formatCurrency(metrics.today_sales_total) : "—"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <p className="text-sm text-slate-500">Today&apos;s Refunds</p>
            <p className="mt-2 text-2xl font-bold text-red-600">
              {metrics ? formatCurrency(metrics.today_refunds_total) : "—"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <p className="text-sm text-slate-500">Today&apos;s Net Sales</p>
            <p className="mt-2 text-2xl font-bold text-emerald-700">
              {metrics ? formatCurrency(metrics.today_net_sales_total) : "—"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <p className="text-sm text-slate-500">Today&apos;s Invoices</p>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {metrics ? metrics.today_invoice_count : "—"}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            Export Daily Sales Workbook (.xlsx)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-slate-600">
            Includes two sheets: <strong>DailySales</strong> (invoice summary
            with totals) and <strong>LineItems</strong> (batch-level FEFO
            breakdown). String cells are sanitized against formula injection.
          </p>

          <div className="grid gap-4 sm:grid-cols-3 items-end">
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">
                Start Date
              </label>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">
                End Date
              </label>
              <Input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
            <div>
              {invalidRange ? (
                <p className="text-xs font-medium text-red-600">
                  Start date cannot be after end date.
                </p>
              ) : (
                <a href={downloadHref}>
                  <Button className="w-full">
                    <Download className="h-4 w-4" />
                    Download Excel Report
                  </Button>
                </a>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </AppShell>
  );
}
