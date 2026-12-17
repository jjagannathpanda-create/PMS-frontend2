"use client";

import * as React from "react";
import { Download, RefreshCw, Search } from "lucide-react";
import { apiFetch, formatDateTime } from "@/lib/client-api";
import type { StockEvent, StockEventType, User } from "@/lib/types";
import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

const EVENT_LABELS: Record<StockEventType, string> = {
  stock_in: "Stock In",
  sale: "Sale",
  adjustment: "Adjustment",
  expired_disposal: "Expired Disposal",
  refund_restock: "Refund Restock",
  transfer_out: "Transfer Out",
  transfer_in: "Transfer In",
};

function eventVariant(type: StockEventType) {
  if (type === "stock_in" || type === "refund_restock" || type === "transfer_in")
    return "default" as const;
  if (type === "expired_disposal") return "destructive" as const;
  if (type === "adjustment" || type === "transfer_out") return "warning" as const;
  return "secondary" as const;
}

export function StockEventsView({ user }: { user: User }) {
  const [query, setQuery] = React.useState("");
  const [eventType, setEventType] = React.useState<string>("");
  const [startDate, setStartDate] = React.useState("");
  const [endDate, setEndDate] = React.useState("");
  const [events, setEvents] = React.useState<StockEvent[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const buildQueryString = React.useCallback(() => {
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (eventType) params.set("event_type", eventType);
    if (startDate) params.set("start_date", startDate);
    if (endDate) params.set("end_date", endDate);
    return params.toString();
  }, [query, eventType, startDate, endDate]);

  const loadEvents = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = buildQueryString();
      const data = await apiFetch<StockEvent[]>(
        `/stock/events${qs ? `?${qs}` : ""}`
      );
      setEvents(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load stock events"
      );
    } finally {
      setLoading(false);
    }
  }, [buildQueryString]);

  React.useEffect(() => {
    loadEvents();
    // Initial load; filters apply explicitly on submit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const invalidRange = Boolean(startDate && endDate && startDate > endDate);
  const exportQs = buildQueryString();
  const exportHref = `/api/proxy/stock/events/export${
    exportQs ? `?${exportQs}` : ""
  }`;

  return (
    <AppShell
      user={user}
      title="Stock Event Report"
      description="Complete inventory ledger across Excel imports, POS sales, refund restocks, and adjustments"
      actions={
        <>
          <Button
            variant="outline"
            size="sm"
            onClick={loadEvents}
            disabled={loading}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          {!invalidRange && (
            <a href={exportHref}>
              <Button size="sm">
                <Download className="h-4 w-4" />
                Export .xlsx
              </Button>
            </a>
          )}
        </>
      }
    >
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Filter Ledger</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadEvents();
            }}
            className="grid gap-3 sm:grid-cols-5 items-end"
          >
            <div className="space-y-1 sm:col-span-2">
              <label className="text-xs font-medium text-slate-600">
                Search SKU, Medicine, Batch, or Reference
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  placeholder="MED-1001, INV-..., PRC-26A..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="pl-9"
                />
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">
                Event Type
              </label>
              <select
                value={eventType}
                onChange={(e) => setEventType(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-white px-3 text-sm"
              >
                <option value="">All Events</option>
                <option value="stock_in">Stock In</option>
                <option value="sale">Sale</option>
                <option value="refund_restock">Refund Restock</option>
                <option value="transfer_out">Transfer Out</option>
                <option value="transfer_in">Transfer In</option>
                <option value="adjustment">Adjustment</option>
                <option value="expired_disposal">Expired Disposal</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">
                From Date
              </label>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div className="flex gap-2">
              <div className="flex-1 space-y-1">
                <label className="text-xs font-medium text-slate-600">
                  To Date
                </label>
                <Input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
              <Button type="submit" className="self-end" disabled={loading || invalidRange}>
                Apply
              </Button>
            </div>
          </form>
          {invalidRange && (
            <p className="mt-2 text-xs font-medium text-red-600">
              From Date cannot be after To Date.
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Stock Movement History ({events.length})</CardTitle>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">Date & Time</th>
                <th className="px-4 py-3">Medicine / Batch</th>
                <th className="px-4 py-3">Event</th>
                <th className="px-4 py-3 text-right">Change</th>
                <th className="px-4 py-3 text-right">Balance</th>
                <th className="px-4 py-3">Reference & Notes</th>
                <th className="px-4 py-3">Staff</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!loading && events.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-8 text-center text-slate-500"
                  >
                    No stock events recorded for the selected filters yet.
                  </td>
                </tr>
              )}
              {events.map((ev) => (
                <tr key={ev.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                    {formatDateTime(ev.created_at)}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900">{ev.item_name}</p>
                    <p className="font-mono text-xs text-slate-500">
                      {ev.sku} • Batch {ev.batch_number}
                      {ev.store_name
                        ? ` • ${
                            ev.store_code === "WAREHOUSE" ? "Indent" : ev.store_name
                          }`
                        : ""}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={eventVariant(ev.event_type)}>
                      {EVENT_LABELS[ev.event_type]}
                    </Badge>
                  </td>
                  <td
                    className={`px-4 py-3 text-right font-semibold ${
                      ev.quantity_delta >= 0
                        ? "text-emerald-700"
                        : "text-red-600"
                    }`}
                  >
                    {ev.quantity_delta > 0
                      ? `+${ev.quantity_delta}`
                      : ev.quantity_delta}
                  </td>
                  <td className="px-4 py-3 text-right text-xs text-slate-700 whitespace-nowrap">
                    {ev.quantity_before} →{" "}
                    <span className="font-semibold text-slate-900">
                      {ev.quantity_after}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {ev.reference && (
                      <p className="font-mono text-xs text-slate-800">
                        {ev.reference}
                      </p>
                    )}
                    {ev.notes && (
                      <p className="text-xs text-slate-500">{ev.notes}</p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                    {ev.performed_by_name}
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
