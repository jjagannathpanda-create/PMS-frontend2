"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Clock,
  FileText,
  IndianRupee,
  Package,
  RefreshCw,
  ShoppingCart,
} from "lucide-react";
import {
  apiFetch,
  formatCurrency,
  formatDateTime,
} from "@/lib/client-api";
import type { DashboardMetrics, User } from "@/lib/types";
import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function DashboardView({ user }: { user: User }) {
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
      setError(
        err instanceof Error ? err.message : "Failed to load dashboard metrics"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadMetrics();
  }, [loadMetrics]);

  return (
    <AppShell
      user={user}
      title="Dashboard"
      description="Live sales, stock health, and recent pharmacy activity"
      actions={
        <>
          <Button
            variant="outline"
            size="sm"
            onClick={loadMetrics}
            disabled={loading}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Link href="/pos">
            <Button size="sm">
              <ShoppingCart className="h-4 w-4" />
              New POS Bill
            </Button>
          </Link>
        </>
      }
    >
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {metrics &&
        (metrics.requested_transfers_count > 0 ||
          metrics.in_transit_transfers_count > 0) && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-medium text-slate-700">
                Store Indents:
              </span>
              <span className="font-semibold text-amber-700">
                {metrics.requested_transfers_count} Requested
              </span>
              <span className="text-slate-300">|</span>
              <span className="font-semibold text-blue-700">
                {metrics.in_transit_transfers_count} In Transit
              </span>
            </div>
            <Link
              href="/indent"
              className="text-xs font-semibold text-emerald-700 hover:underline"
            >
              Open Indent →
            </Link>
          </div>
        )}

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between text-slate-500 text-sm">
              <span>Today&apos;s Net Sales</span>
              <IndianRupee className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {metrics ? formatCurrency(metrics.today_net_sales_total) : "—"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {metrics
                ? `${metrics.today_invoice_count} invoice(s) • Refunds ${formatCurrency(
                    metrics.today_refunds_total
                  )}`
                : "Loading..."}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between text-slate-500 text-sm">
              <span>Active Stock</span>
              <Package className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {metrics ? metrics.total_stock_units.toLocaleString("en-IN") : "—"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {metrics
                ? `Pharmacy ${metrics.pharmacy_stock_units.toLocaleString(
                    "en-IN"
                  )} • Indent ${metrics.warehouse_stock_units.toLocaleString(
                    "en-IN"
                  )}`
                : "Loading..."}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between text-slate-500 text-sm">
              <span>Low Stock Items</span>
              <AlertTriangle className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {metrics ? metrics.low_stock_count : "—"}
            </p>
            <Link
              href="/inventory"
              className="mt-1 inline-block text-xs font-medium text-emerald-700 hover:underline"
            >
              View inventory alerts →
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between text-slate-500 text-sm">
              <span>Expiry Alerts</span>
              <Clock className="h-4 w-4 text-red-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {metrics ? metrics.expiring_soon_count : "—"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {metrics
                ? `${metrics.expired_batch_count} expired batch(es) in stock`
                : "Next 30 days"}
            </p>
          </CardContent>
        </Card>
      </section>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Recent Invoices</CardTitle>
          <Link
            href="/invoices"
            className="text-xs font-medium text-emerald-700 hover:underline"
          >
            View all invoices →
          </Link>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-5 py-3">Invoice #</th>
                <th className="px-5 py-3">Customer</th>
                <th className="px-5 py-3">Pharmacist</th>
                <th className="px-5 py-3">Payment</th>
                <th className="px-5 py-3 text-right">Total</th>
                <th className="px-5 py-3">Date</th>
                <th className="px-5 py-3 text-right">PDF</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!loading && metrics?.recent_invoices.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-8 text-center text-slate-500"
                  >
                    No invoices created yet. Start a sale from POS Billing.
                  </td>
                </tr>
              )}
              {metrics?.recent_invoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-slate-50">
                  <td className="px-5 py-3 font-medium text-slate-900">
                    {inv.invoice_number}
                  </td>
                  <td className="px-5 py-3 text-slate-700">
                    {inv.customer_name}
                    {inv.customer_phone ? (
                      <span className="ml-2 text-xs text-slate-400">
                        {inv.customer_phone}
                      </span>
                    ) : null}
                  </td>
                  <td className="px-5 py-3 text-slate-600">
                    {inv.pharmacist_name}
                  </td>
                  <td className="px-5 py-3">
                    <Badge variant="secondary" className="uppercase">
                      {inv.payment_method}
                    </Badge>
                  </td>
                  <td className="px-5 py-3 text-right font-semibold text-slate-900">
                    {formatCurrency(inv.grand_total)}
                  </td>
                  <td className="px-5 py-3 text-slate-500">
                    {formatDateTime(inv.created_at)}
                  </td>
                  <td className="px-5 py-3 text-right">
                    <a
                      href={`/api/proxy/invoices/${inv.id}/pdf`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      PDF
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </AppShell>
  );
}
