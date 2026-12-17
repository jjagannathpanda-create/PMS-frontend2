"use client";

import * as React from "react";
import { Eye, FileText, Pencil, RefreshCw, RotateCcw, Search } from "lucide-react";
import {
  apiFetch,
  formatCurrency,
  formatDate,
  formatDateTime,
} from "@/lib/client-api";
import type {
  InvoiceDetail,
  InvoiceSummary,
  PaymentMethod,
  SalesRefund,
  User,
} from "@/lib/types";
import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";

export function InvoicesView({ user }: { user: User }) {
  const [query, setQuery] = React.useState("");
  const [startDate, setStartDate] = React.useState("");
  const [endDate, setEndDate] = React.useState("");
  const [invoices, setInvoices] = React.useState<InvoiceSummary[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [selected, setSelected] = React.useState<InvoiceDetail | null>(null);
  const [detailLoading, setDetailLoading] = React.useState(false);

  const [editing, setEditing] = React.useState<InvoiceSummary | null>(null);
  const [editCustomerName, setEditCustomerName] = React.useState("");
  const [editCustomerPhone, setEditCustomerPhone] = React.useState("");
  const [editError, setEditError] = React.useState<string | null>(null);
  const [savingEdit, setSavingEdit] = React.useState(false);

  const [refundTarget, setRefundTarget] = React.useState<InvoiceDetail | null>(
    null
  );
  const [refundQtyByLine, setRefundQtyByLine] = React.useState<
    Record<number, number>
  >({});
  const [restockByLine, setRestockByLine] = React.useState<
    Record<number, boolean>
  >({});
  const [refundMethod, setRefundMethod] =
    React.useState<PaymentMethod>("cash");
  const [refundReason, setRefundReason] = React.useState("");
  const [refundError, setRefundError] = React.useState<string | null>(null);
  const [savingRefund, setSavingRefund] = React.useState(false);
  const [lastRefund, setLastRefund] = React.useState<SalesRefund | null>(null);

  const todayIso = new Date().toISOString().slice(0, 10);

  const loadInvoices = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (startDate) params.set("start_date", startDate);
      if (endDate) params.set("end_date", endDate);
      const qs = params.toString() ? `?${params.toString()}` : "";
      const data = await apiFetch<InvoiceSummary[]>(`/invoices${qs}`);
      setInvoices(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load invoices"
      );
    } finally {
      setLoading(false);
    }
  }, [query, startDate, endDate]);

  React.useEffect(() => {
    loadInvoices();
    // Initial load only; filters submit explicitly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function openDetail(invoiceId: number) {
    setDetailLoading(true);
    try {
      const detail = await apiFetch<InvoiceDetail>(`/invoices/${invoiceId}`);
      setSelected(detail);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load invoice detail"
      );
    } finally {
      setDetailLoading(false);
    }
  }

  function openEditModal(invoice: InvoiceSummary) {
    setEditError(null);
    setEditing(invoice);
    setEditCustomerName(invoice.customer_name);
    setEditCustomerPhone(invoice.customer_phone ?? "");
  }

  async function openRefundModal(invoiceId: number) {
    setDetailLoading(true);
    setRefundError(null);
    try {
      const detail = await apiFetch<InvoiceDetail>(`/invoices/${invoiceId}`);
      const initialQty: Record<number, number> = {};
      const initialRestock: Record<number, boolean> = {};
      for (const line of detail.items) {
        initialQty[line.id] = 0;
        initialRestock[line.id] = line.expiry_date > todayIso;
      }
      setRefundQtyByLine(initialQty);
      setRestockByLine(initialRestock);
      setRefundMethod(detail.payment_method);
      setRefundReason("");
      setRefundTarget(detail);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load invoice for refund"
      );
    } finally {
      setDetailLoading(false);
    }
  }

  function fillAllRemainingRefund() {
    if (!refundTarget) return;
    const nextQty: Record<number, number> = {};
    for (const line of refundTarget.items) {
      nextQty[line.id] = line.remaining_quantity;
    }
    setRefundQtyByLine(nextQty);
  }

  const estimatedRefundAmount = React.useMemo(() => {
    if (!refundTarget) return 0;
    let rawSum = 0;
    for (const line of refundTarget.items) {
      const qty = refundQtyByLine[line.id] || 0;
      if (qty > 0 && line.quantity > 0) {
        rawSum += (Number(line.line_total) * qty) / line.quantity;
      }
    }
    const gross =
      Number(refundTarget.subtotal) + Number(refundTarget.tax_total);
    const discount = Number(refundTarget.discount);
    if (discount > 0 && gross > 0) {
      rawSum = rawSum * (1 - discount / gross);
    }
    const maxRemaining = Math.max(
      0,
      Number(refundTarget.grand_total) - Number(refundTarget.refunded_total)
    );
    return Math.min(maxRemaining, Math.max(0, rawSum));
  }, [refundTarget, refundQtyByLine]);

  async function handleSubmitRefund(e: React.FormEvent) {
    e.preventDefault();
    if (!refundTarget) return;
    setRefundError(null);

    const trimmedReason = refundReason.trim();
    if (trimmedReason.length < 2) {
      setRefundError("Refund reason must be at least 2 characters");
      return;
    }

    const linesToReturn = refundTarget.items
      .filter((line) => (refundQtyByLine[line.id] || 0) > 0)
      .map((line) => ({
        invoice_item_id: line.id,
        quantity: refundQtyByLine[line.id],
        restock:
          line.expiry_date > todayIso
            ? Boolean(restockByLine[line.id])
            : false,
      }));

    if (linesToReturn.length === 0) {
      setRefundError("Select at least 1 unit to refund");
      return;
    }

    setSavingRefund(true);
    try {
      const created = await apiFetch<SalesRefund>(
        `/invoices/${refundTarget.id}/refunds`,
        {
          method: "POST",
          body: JSON.stringify({
            payment_method: refundMethod,
            reason: trimmedReason,
            items: linesToReturn,
          }),
        }
      );
      setLastRefund(created);
      setRefundTarget(null);
      await loadInvoices();
      if (selected && selected.id === created.invoice_id) {
        const refreshed = await apiFetch<InvoiceDetail>(
          `/invoices/${created.invoice_id}`
        );
        setSelected(refreshed);
      }
    } catch (err) {
      setRefundError(
        err instanceof Error ? err.message : "Failed to process sales refund"
      );
    } finally {
      setSavingRefund(false);
    }
  }

  async function handleSaveCustomer(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;

    const trimmedName = editCustomerName.trim();
    if (!trimmedName) {
      setEditError("Customer name cannot be blank");
      return;
    }

    setSavingEdit(true);
    setEditError(null);
    try {
      const updated = await apiFetch<InvoiceDetail>(`/invoices/${editing.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          customer_name: trimmedName,
          customer_phone: editCustomerPhone.trim() || null,
        }),
      });
      setInvoices((prev) =>
        prev.map((inv) =>
          inv.id === updated.id
            ? {
                ...inv,
                customer_name: updated.customer_name,
                customer_phone: updated.customer_phone,
              }
            : inv
        )
      );
      if (selected && selected.id === updated.id) {
        setSelected(updated);
      }
      setEditing(null);
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : "Failed to update customer details"
      );
    } finally {
      setSavingEdit(false);
    }
  }

  return (
    <AppShell
      user={user}
      title="Invoices"
      description="Search sales history, inspect FEFO batch line items, and download A4 PDFs"
      actions={
        <Button
          variant="outline"
          size="sm"
          onClick={loadInvoices}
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

      {lastRefund && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <span>
            Processed refund <strong>{lastRefund.refund_number}</strong> (
            {formatCurrency(lastRefund.refund_total)}) for{" "}
            {lastRefund.invoice_number}.
          </span>
          <a
            href={`/api/proxy/invoices/${lastRefund.invoice_id}/refunds/${lastRefund.id}/pdf`}
            target="_blank"
            rel="noreferrer"
          >
            <Button size="sm" variant="outline">
              <FileText className="h-3.5 w-3.5" />
              Open Refund Bill PDF
            </Button>
          </a>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Filter Invoices</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadInvoices();
            }}
            className="grid gap-3 sm:grid-cols-4 items-end"
          >
            <div className="space-y-1 sm:col-span-2">
              <label className="text-xs font-medium text-slate-600">
                Search Invoice #, Customer, or Phone
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  placeholder="INV-2026... or customer name"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="pl-9"
                />
              </div>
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
              <Button type="submit" className="self-end" disabled={loading}>
                Apply
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-5 py-3">Invoice #</th>
                <th className="px-5 py-3">Customer</th>
                <th className="px-5 py-3">Pharmacist</th>
                <th className="px-5 py-3">Payment</th>
                <th className="px-5 py-3 text-right">Grand Total</th>
                <th className="px-5 py-3">Date</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!loading && invoices.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-8 text-center text-slate-500"
                  >
                    No invoices found for the selected filters.
                  </td>
                </tr>
              )}
              {invoices.map((inv) => {
                const refundedAmt = Number(inv.refunded_total || 0);
                const grandAmt = Number(inv.grand_total || 0);
                const fullyRefunded =
                  grandAmt > 0 && refundedAmt >= grandAmt;
                return (
                  <tr key={inv.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 font-medium text-slate-900">
                      <div className="flex items-center gap-2">
                        <span>{inv.invoice_number}</span>
                        {refundedAmt > 0 && (
                          <Badge
                            variant={fullyRefunded ? "destructive" : "warning"}
                          >
                            {fullyRefunded ? "Refunded" : "Partial Refund"}
                          </Badge>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-3">
                      <p className="text-slate-800">{inv.customer_name}</p>
                      {inv.customer_phone && (
                        <p className="text-xs text-slate-400">
                          {inv.customer_phone}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-3 text-slate-600">
                      {inv.pharmacist_name}
                    </td>
                    <td className="px-5 py-3">
                      <Badge variant="secondary" className="uppercase">
                        {inv.payment_method}
                      </Badge>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <p
                        className={`font-semibold ${
                          refundedAmt > 0 ? "text-emerald-700" : "text-slate-900"
                        }`}
                      >
                        {formatCurrency(
                          refundedAmt > 0 ? inv.net_total : inv.grand_total
                        )}
                      </p>
                    </td>
                    <td className="px-5 py-3 text-slate-500">
                      {formatDateTime(inv.created_at)}
                    </td>
                    <td className="px-5 py-3 text-right space-x-1.5 whitespace-nowrap">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openEditModal(inv)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={detailLoading || fullyRefunded}
                        onClick={() => openRefundModal(inv.id)}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Refund
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={detailLoading}
                        onClick={() => openDetail(inv.id)}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Details
                      </Button>
                      <a
                        href={`/api/proxy/invoices/${inv.id}/pdf`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <Button size="sm">
                          <FileText className="h-3.5 w-3.5" />
                          PDF
                        </Button>
                      </a>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Modal
        open={selected !== null}
        onClose={() => setSelected(null)}
        title={selected ? `Invoice ${selected.invoice_number}` : ""}
        subtitle={
          selected
            ? `${selected.customer_name} • ${formatDateTime(selected.created_at)} • Billed by ${selected.pharmacist_name}`
            : undefined
        }
        maxWidthClass="max-w-3xl"
      >
        {selected && (
          <div className="space-y-4">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                    <th className="px-3 py-2">Item</th>
                    <th className="px-3 py-2">Batch</th>
                    <th className="px-3 py-2">Expiry</th>
                    <th className="px-3 py-2 text-right">Sold</th>
                    <th className="px-3 py-2 text-right">Returned</th>
                    <th className="px-3 py-2 text-right">Unit Price</th>
                    <th className="px-3 py-2 text-right">Tax</th>
                    <th className="px-3 py-2 text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selected.items.map((line) => (
                    <tr key={line.id}>
                      <td className="px-3 py-2">
                        <p className="font-medium text-slate-900">
                          {line.item_name}
                        </p>
                        <p className="font-mono text-xs text-slate-500">
                          {line.sku}
                        </p>
                      </td>
                      <td className="px-3 py-2 font-mono text-xs">
                        {line.batch_number}
                      </td>
                      <td className="px-3 py-2">
                        {formatDate(line.expiry_date)}
                      </td>
                      <td className="px-3 py-2 text-right">{line.quantity}</td>
                      <td className="px-3 py-2 text-right text-amber-700">
                        {line.refunded_quantity}
                      </td>
                      <td className="px-3 py-2 text-right">
                        {formatCurrency(line.unit_price)}
                      </td>
                      <td className="px-3 py-2 text-right">
                        {formatCurrency(line.tax_amount)}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold">
                        {formatCurrency(line.line_total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="ml-auto max-w-xs space-y-1 rounded-lg bg-slate-50 p-3 text-sm">
              {Number(selected.refunded_total) > 0 ? (
                <div className="flex justify-between font-bold text-emerald-700">
                  <span>Net Total</span>
                  <span>{formatCurrency(selected.net_total)}</span>
                </div>
              ) : (
                <>
                  <div className="flex justify-between text-slate-600">
                    <span>Subtotal</span>
                    <span>{formatCurrency(selected.subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Tax Total</span>
                    <span>{formatCurrency(selected.tax_total)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Discount</span>
                    <span>- {formatCurrency(selected.discount)}</span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-1.5 font-bold text-slate-900">
                    <span>Grand Total</span>
                    <span>{formatCurrency(selected.grand_total)}</span>
                  </div>
                </>
              )}
            </div>

            {selected.refunds.length > 0 && (
              <div className="space-y-2 border-t pt-3">
                <h4 className="text-sm font-semibold text-slate-900">
                  Refund History ({selected.refunds.length})
                </h4>
                <div className="space-y-2">
                  {selected.refunds.map((ref) => (
                    <div
                      key={ref.id}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-slate-900">
                          {ref.refund_number}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-red-600">
                            Refunded: {formatCurrency(ref.refund_total)} ({ref.payment_method.toUpperCase()})
                          </span>
                          <a
                            href={`/api/proxy/invoices/${selected.id}/refunds/${ref.id}/pdf`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            <Button size="sm" variant="outline" className="h-7 px-2 text-xs">
                              <FileText className="h-3 w-3" />
                              Refund Bill PDF
                            </Button>
                          </a>
                        </div>
                      </div>
                      <p className="text-slate-600">
                        Reason: {ref.reason} • By {ref.processed_by_name} on{" "}
                        {formatDateTime(ref.created_at)}
                      </p>
                      <div className="text-slate-500">
                        {ref.items
                          .map(
                            (ri) =>
                              `${ri.item_name} (${ri.batch_number}) × ${ri.quantity} [${
                                ri.restocked ? "Restocked" : "Not Restocked"
                              }]`
                          )
                          .join(" • ")}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing ? `Edit Customer — ${editing.invoice_number}` : ""}
        subtitle="Update customer name or phone number without altering billed items or totals"
        maxWidthClass="max-w-md"
      >
        {editing && (
          <form onSubmit={handleSaveCustomer} className="space-y-4">
            {editError && (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {editError}
              </div>
            )}
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">
                Customer Name
              </label>
              <Input
                value={editCustomerName}
                onChange={(e) => setEditCustomerName(e.target.value)}
                maxLength={120}
                required
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">
                Customer Phone
              </label>
              <Input
                value={editCustomerPhone}
                onChange={(e) => setEditCustomerPhone(e.target.value)}
                placeholder="Optional"
                maxLength={20}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditing(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={savingEdit}>
                {savingEdit ? "Saving..." : "Save Changes"}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        open={refundTarget !== null}
        onClose={() => setRefundTarget(null)}
        title={
          refundTarget
            ? `Process Sales Refund — ${refundTarget.invoice_number}`
            : ""
        }
        subtitle={
          refundTarget
            ? Number(refundTarget.refunded_total) > 0
              ? `Customer: ${refundTarget.customer_name} • Previously Refunded: ${formatCurrency(
                  refundTarget.refunded_total
                )}`
              : `Customer: ${refundTarget.customer_name}`
            : undefined
        }
        maxWidthClass="max-w-3xl"
      >
        {refundTarget && (
          <form onSubmit={handleSubmitRefund} className="space-y-4">
            {refundError && (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {refundError}
              </div>
            )}

            <div className="flex items-center justify-between">
              <p className="text-xs text-slate-500">
                Choose return quantities per item (partial or full return).
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={fillAllRemainingRefund}
              >
                Return All Remaining
              </Button>
            </div>

            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                    <th className="px-3 py-2">Medicine & Batch</th>
                    <th className="px-3 py-2 text-right">Sold</th>
                    <th className="px-3 py-2 text-right">Returned</th>
                    <th className="px-3 py-2 text-right">Left</th>
                    <th className="px-3 py-2 text-right">Return Qty</th>
                    <th className="px-3 py-2 text-center">Restock</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {refundTarget.items.map((line) => {
                    const expired = line.expiry_date <= todayIso;
                    const disabledLine = line.remaining_quantity <= 0;
                    return (
                      <tr key={line.id}>
                        <td className="px-3 py-2">
                          <p className="font-medium text-slate-900">
                            {line.item_name}
                          </p>
                          <p className="font-mono text-xs text-slate-500">
                            {line.batch_number} • Exp {formatDate(line.expiry_date)}
                          </p>
                        </td>
                        <td className="px-3 py-2 text-right">{line.quantity}</td>
                        <td className="px-3 py-2 text-right text-slate-500">
                          {line.refunded_quantity}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold">
                          {line.remaining_quantity}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <Input
                            type="number"
                            min={0}
                            max={line.remaining_quantity}
                            disabled={disabledLine}
                            value={refundQtyByLine[line.id] ?? 0}
                            onChange={(e) => {
                              const raw = parseInt(e.target.value, 10);
                              const clamped = Number.isNaN(raw)
                                ? 0
                                : Math.min(
                                    line.remaining_quantity,
                                    Math.max(0, raw)
                                  );
                              setRefundQtyByLine((prev) => ({
                                ...prev,
                                [line.id]: clamped,
                              }));
                            }}
                            className="h-8 w-20 ml-auto text-right"
                          />
                        </td>
                        <td className="px-3 py-2 text-center">
                          {expired ? (
                            <span className="text-xs font-medium text-red-600">
                              Expired
                            </span>
                          ) : (
                            <input
                              type="checkbox"
                              disabled={disabledLine}
                              checked={Boolean(restockByLine[line.id])}
                              onChange={(e) =>
                                setRestockByLine((prev) => ({
                                  ...prev,
                                  [line.id]: e.target.checked,
                                }))
                              }
                            />
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600">
                  Refund Method
                </label>
                <select
                  value={refundMethod}
                  onChange={(e) =>
                    setRefundMethod(e.target.value as PaymentMethod)
                  }
                  className="flex h-9 w-full rounded-md border border-input bg-white px-3 text-sm"
                >
                  <option value="cash">Cash</option>
                  <option value="upi">UPI</option>
                  <option value="card">Card</option>
                </select>
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs font-medium text-slate-600">
                  Refund Reason (required)
                </label>
                <Input
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  placeholder="e.g. Prescription changed / Unopened return"
                  maxLength={255}
                  required
                />
              </div>
            </div>

            <div className="flex items-center justify-between rounded-lg bg-slate-50 px-4 py-3 text-sm">
              <span className="text-slate-600">Estimated Refund Amount</span>
              <span className="text-base font-bold text-red-600">
                {formatCurrency(estimatedRefundAmount)}
              </span>
            </div>

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setRefundTarget(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={savingRefund}
              >
                {savingRefund ? "Processing Refund..." : "Confirm Sales Refund"}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </AppShell>
  );
}
