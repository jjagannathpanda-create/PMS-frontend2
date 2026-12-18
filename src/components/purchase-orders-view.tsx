"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Download,
  Eye,
  FileText,
  PackageCheck,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
  Upload,
} from "lucide-react";
import {
  apiFetch,
  apiUpload,
  formatCurrency,
  formatDate,
  formatDateTime,
} from "@/lib/client-api";
import type {
  ExcelImportSummary,
  ItemSummary,
  PurchaseOrder,
  PurchaseOrderStatus,
  PurchaseRequisition,
  User,
  Vendor,
  VendorLastPrice,
} from "@/lib/types";
import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";

interface DraftPOLine {
  item_id: string;
  ordered_qty: string;
  expected_unit_cost: string;
  is_auto_price?: boolean;
}

function poStatusVariant(status: PurchaseOrderStatus) {
  if (status === "completed") return "default" as const;
  if (status === "cancelled" || status === "short_closed")
    return "destructive" as const;
  if (status === "partially_received" || status === "sent")
    return "warning" as const;
  return "secondary" as const;
}

export function PurchaseOrdersView({
  user,
  initialPrId,
}: {
  user: User;
  initialPrId?: number | null;
}) {
  const router = useRouter();
  const isAdmin = user.role === "admin";
  const [query, setQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("");
  const [orders, setOrders] = React.useState<PurchaseOrder[]>([]);
  const [vendors, setVendors] = React.useState<Vendor[]>([]);
  const [items, setItems] = React.useState<ItemSummary[]>([]);
  const [approvedPrs, setApprovedPrs] = React.useState<PurchaseRequisition[]>(
    []
  );
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [poFile, setPoFile] = React.useState<File | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [importSummary, setImportSummary] =
    React.useState<ExcelImportSummary | null>(null);

  const [viewing, setViewing] = React.useState<PurchaseOrder | null>(null);

  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<PurchaseOrder | null>(null);
  const [vendorId, setVendorId] = React.useState("");
  const [requisitionId, setRequisitionId] = React.useState<string>("");
  const [expectedDate, setExpectedDate] = React.useState("");
  const [statusVal, setStatusVal] =
    React.useState<PurchaseOrderStatus>("draft");
  const [notes, setNotes] = React.useState("");
  const [lines, setLines] = React.useState<DraftPOLine[]>([]);
  const [lastPrices, setLastPrices] = React.useState<
    Record<string, VendorLastPrice>
  >({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  const [deleting, setDeleting] = React.useState<PurchaseOrder | null>(null);
  const [deletingBusy, setDeletingBusy] = React.useState(false);
  const prefillHandled = React.useRef(false);

  const loadData = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (statusFilter) params.set("status", statusFilter);
      const qs = params.toString() ? `?${params.toString()}` : "";

      const [poData, vendorsData, itemsData, prData] = await Promise.all([
        apiFetch<PurchaseOrder[]>(`/purchase-orders${qs}`),
        apiFetch<Vendor[]>("/vendors"),
        apiFetch<ItemSummary[]>("/items"),
        apiFetch<PurchaseRequisition[]>("/requisitions?status=approved"),
      ]);
      setOrders(poData);
      setVendors(vendorsData);
      setItems(itemsData);
      setApprovedPrs(prData);
      return { vendorsData, itemsData, prData };
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load purchase orders"
      );
      return null;
    } finally {
      setLoading(false);
    }
  }, [query, statusFilter]);

  React.useEffect(() => {
    if (!modalOpen || !vendorId || !isAdmin) {
      if (!vendorId) setLastPrices({});
      return;
    }
    let cancelled = false;
    apiFetch<Record<string, VendorLastPrice>>(
      `/purchase-orders/last-prices?vendor_id=${vendorId}`
    )
      .then((priceMap) => {
        if (cancelled) return;
        setLastPrices(priceMap);
        if (!editing) {
          setLines((prev) =>
            prev.map((l) => {
              const canOverwrite =
                l.is_auto_price ||
                l.expected_unit_cost === "0" ||
                l.expected_unit_cost === "";
              if (!canOverwrite) return l;
              const match = priceMap[l.item_id];
              if (match) {
                return {
                  ...l,
                  expected_unit_cost: match.unit_cost,
                  is_auto_price: true,
                };
              }
              return l.is_auto_price
                ? { ...l, expected_unit_cost: "0", is_auto_price: false }
                : l;
            })
          );
        }
      })
      .catch(() => {
        if (!cancelled) setLastPrices({});
      });
    return () => {
      cancelled = true;
    };
  }, [modalOpen, vendorId, editing, isAdmin]);

  const applyPrToForm = React.useCallback(
    (
      pr: PurchaseRequisition,
      vendorsList: Vendor[]
    ) => {
      const activeVendors = vendorsList.filter((v) => v.is_active);
      setEditing(null);
      setFormError(null);
      setVendorId(activeVendors[0] ? String(activeVendors[0].id) : "");
      setRequisitionId(String(pr.id));
      setExpectedDate(pr.needed_by ?? "");
      setStatusVal("draft");
      setNotes(`From ${pr.pr_number}${pr.notes ? ` — ${pr.notes}` : ""}`);
      setLines(
        pr.items.map((l) => ({
          item_id: String(l.item_id),
          ordered_qty: String(l.requested_qty),
          expected_unit_cost: "0",
          is_auto_price: true,
        }))
      );
      setModalOpen(true);
    },
    []
  );

  React.useEffect(() => {
    loadData().then((loaded) => {
      if (!loaded || !initialPrId || !isAdmin || prefillHandled.current) return;
      const targetPr = loaded.prData.find((p) => p.id === initialPrId);
      if (targetPr) {
        prefillHandled.current = true;
        applyPrToForm(targetPr, loaded.vendorsData);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function openCreate() {
    const activeVendors = vendors.filter((v) => v.is_active);
    const defaultItemId = items[0] ? String(items[0].id) : "";
    setEditing(null);
    setFormError(null);
    setVendorId(activeVendors[0] ? String(activeVendors[0].id) : "");
    setRequisitionId("");
    setExpectedDate("");
    setStatusVal("draft");
    setNotes("");
    setLines([
      {
        item_id: defaultItemId,
        ordered_qty: "50",
        expected_unit_cost: "0",
        is_auto_price: true,
      },
    ]);
    setModalOpen(true);
  }

  function openEdit(po: PurchaseOrder) {
    setEditing(po);
    setFormError(null);
    setVendorId(String(po.vendor_id));
    setRequisitionId(po.requisition_id ? String(po.requisition_id) : "");
    setExpectedDate(po.expected_date ?? "");
    setStatusVal(po.status);
    setNotes(po.notes ?? "");
    setLines(
      po.items.map((l) => ({
        item_id: String(l.item_id),
        ordered_qty: String(l.ordered_qty),
        expected_unit_cost: String(l.expected_unit_cost),
        is_auto_price: false,
      }))
    );
    setModalOpen(true);
  }

  function handleSelectPr(nextPrId: string) {
    setRequisitionId(nextPrId);
    if (!nextPrId) return;
    const found = approvedPrs.find((p) => String(p.id) === nextPrId);
    if (!found) return;
    if (found.needed_by) setExpectedDate(found.needed_by);
    setNotes(`From ${found.pr_number}${found.notes ? ` — ${found.notes}` : ""}`);
    setLines(
      found.items.map((l) => {
        const match = lastPrices[String(l.item_id)];
        return {
          item_id: String(l.item_id),
          ordered_qty: String(l.requested_qty),
          expected_unit_cost: match ? match.unit_cost : "0",
          is_auto_price: true,
        };
      })
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!vendorId) {
      setFormError("Please select an active vendor");
      return;
    }
    const parsedLines = lines.map((l) => ({
      item_id: Number(l.item_id),
      ordered_qty: Number(l.ordered_qty),
      expected_unit_cost: Number(l.expected_unit_cost || 0),
    }));
    if (
      parsedLines.some(
        (l) =>
          !l.item_id ||
          !Number.isInteger(l.ordered_qty) ||
          l.ordered_qty <= 0 ||
          l.expected_unit_cost < 0
      )
    ) {
      setFormError("Check medicine, positive quantity, and non-negative unit cost");
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        const hasReceipts = editing.items.some((i) => i.received_qty > 0);
        await apiFetch(`/purchase-orders/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            vendor_id: hasReceipts ? undefined : Number(vendorId),
            expected_date: expectedDate || null,
            notes: notes.trim() || null,
            status:
              statusVal === "draft" ||
              statusVal === "sent" ||
              statusVal === "cancelled"
                ? statusVal
                : undefined,
            items: hasReceipts ? undefined : parsedLines,
          }),
        });
      } else {
        await apiFetch("/purchase-orders", {
          method: "POST",
          body: JSON.stringify({
            vendor_id: Number(vendorId),
            requisition_id: requisitionId ? Number(requisitionId) : null,
            expected_date: expectedDate || null,
            notes: notes.trim() || null,
            status: statusVal === "sent" ? "sent" : "draft",
            items: parsedLines,
          }),
        });
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Failed to save Purchase Order"
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleMarkSent(po: PurchaseOrder) {
    setError(null);
    try {
      await apiFetch(`/purchase-orders/${po.id}/send`, { method: "POST" });
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to mark PO as sent"
      );
    }
  }

  async function handleCloseShort(po: PurchaseOrder) {
    setError(null);
    try {
      await apiFetch(`/purchase-orders/${po.id}/close-short`, {
        method: "POST",
      });
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to close PO short"
      );
    }
  }

  async function handleDeleteConfirm() {
    if (!deleting) return;
    setDeletingBusy(true);
    setError(null);
    try {
      await apiFetch(`/purchase-orders/${deleting.id}`, { method: "DELETE" });
      setDeleting(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete PO");
      setDeleting(null);
    } finally {
      setDeletingBusy(false);
    }
  }

  async function handleUpload() {
    if (!poFile) return;
    setUploading(true);
    setError(null);
    setImportSummary(null);
    try {
      const summary = await apiUpload<ExcelImportSummary>(
        "/purchase-orders/import",
        poFile
      );
      setImportSummary(summary);
      setPoFile(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "PO upload failed");
    } finally {
      setUploading(false);
    }
  }

  return (
    <AppShell
      user={user}
      title="Purchase Orders (PO)"
      description="Convert approved PRs into Purchase Orders, export PDF/Excel, and send to Vendors"
      actions={
        <div className="flex items-center gap-2">
          {isAdmin && (
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              New Purchase Order
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={loadData}
            disabled={loading}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      }
    >
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {importSummary && (
        <Card className="border-emerald-200">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-emerald-800">
              PO Excel Import: {importSummary.filename}
            </CardTitle>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setImportSummary(null)}
            >
              Dismiss
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <Badge variant="secondary">Total: {importSummary.total_rows}</Badge>
              <Badge variant="default">Imported: {importSummary.inserted}</Badge>
              <Badge
                variant={
                  importSummary.failed_rows > 0 ? "destructive" : "secondary"
                }
              >
                Failed: {importSummary.failed_rows}
              </Badge>
            </div>
            {importSummary.errors.length > 0 && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800 space-y-1">
                {importSummary.errors.map((err, idx) => (
                  <p key={idx}>
                    Row {err.row}
                    {err.sku ? ` (${err.sku})` : ""}: {err.error}
                  </p>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {isAdmin && (
        <Card>
          <CardContent className="pt-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <a href="/api/proxy/purchase-orders/template">
                <Button variant="outline" size="sm">
                  <Download className="h-4 w-4" />
                  PO Template .xlsx
                </Button>
              </a>
              <span>
                Approved PRs waiting for PO:{" "}
                <strong className="text-slate-900">{approvedPrs.length}</strong>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Input
                type="file"
                accept=".xlsx"
                onChange={(e) => setPoFile(e.target.files?.[0] ?? null)}
                className="max-w-xs"
              />
              <Button
                size="sm"
                variant="outline"
                onClick={handleUpload}
                disabled={!poFile || uploading}
              >
                <Upload className="h-4 w-4" />
                {uploading ? "Uploading..." : "Upload POs"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle>Purchase Orders ({orders.length})</CardTitle>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadData();
            }}
            className="flex flex-wrap items-center gap-2"
          >
            <div className="relative w-56">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search PO # or vendor..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="pl-9"
              />
            </div>
            <select
              className="h-10 rounded-md border border-slate-300 bg-white px-3 text-sm"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">All Statuses</option>
              <option value="draft">Draft</option>
              <option value="sent">Sent</option>
              <option value="partially_received">Partially Received</option>
              <option value="completed">Completed</option>
              <option value="short_closed">Short Closed</option>
              <option value="cancelled">Cancelled</option>
            </select>
            <Button type="submit" size="sm" disabled={loading}>
              Filter
            </Button>
          </form>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                <th className="px-5 py-3">PO #</th>
                <th className="px-5 py-3">Vendor</th>
                <th className="px-5 py-3">Items (Rec / Ord)</th>
                <th className="px-5 py-3">Expected</th>
                <th className="px-5 py-3 text-right">Total Est.</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!loading && orders.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-slate-500">
                    No purchase orders found.
                  </td>
                </tr>
              )}
              {orders.map((po) => {
                const ordered = po.items.reduce((s, l) => s + l.ordered_qty, 0);
                const received = po.items.reduce((s, l) => s + l.received_qty, 0);
                const editable =
                  po.status === "draft" ||
                  po.status === "sent" ||
                  po.status === "partially_received";
                return (
                  <tr key={po.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 font-medium text-slate-900">
                      <p>{po.po_number}</p>
                      {po.pr_number && (
                        <p className="text-xs text-slate-500">
                          From {po.pr_number}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-3 text-slate-700">
                      <p>{po.vendor_name}</p>
                      <p className="font-mono text-xs text-slate-500">
                        {po.vendor_code}
                      </p>
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-600">
                      <span className="font-semibold text-slate-900">
                        {received}
                      </span>{" "}
                      / {ordered} units ({po.items.length} line
                      {po.items.length === 1 ? "" : "s"})
                    </td>
                    <td className="px-5 py-3 text-slate-600">
                      {formatDate(po.expected_date)}
                    </td>
                    <td className="px-5 py-3 text-right font-semibold text-slate-900">
                      {formatCurrency(po.total_amount)}
                    </td>
                    <td className="px-5 py-3">
                      <Badge
                        variant={poStatusVariant(po.status)}
                        className="uppercase"
                      >
                        {po.status.replace("_", " ")}
                      </Badge>
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap space-x-1.5">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setViewing(po)}
                        title="View PO lines"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                      <a
                        href={`/api/proxy/purchase-orders/${po.id}/pdf`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <Button variant="outline" size="sm" title="PO PDF">
                          <FileText className="h-3.5 w-3.5" />
                        </Button>
                      </a>
                      <a href={`/api/proxy/purchase-orders/${po.id}/export`}>
                        <Button variant="outline" size="sm" title="Export .xlsx">
                          <Download className="h-3.5 w-3.5" />
                        </Button>
                      </a>
                      {isAdmin && po.status === "draft" && (
                        <Button
                          size="sm"
                          onClick={() => handleMarkSent(po)}
                          title="Mark as Sent to Vendor"
                        >
                          <Send className="h-3.5 w-3.5" />
                          Send
                        </Button>
                      )}
                      {(po.status === "sent" ||
                        po.status === "partially_received") && (
                        <>
                          <a href={`/api/proxy/grn/template?po_id=${po.id}`}>
                            <Button
                              variant="outline"
                              size="sm"
                              title="Download GRN .xlsx pre-filled for this PO"
                            >
                              GRN .xlsx
                            </Button>
                          </a>
                          <Button
                            size="sm"
                            onClick={() => router.push(`/grn?po_id=${po.id}`)}
                            title="Record Goods Receipt (GRN)"
                          >
                            <PackageCheck className="h-3.5 w-3.5" />
                            Receive GRN
                          </Button>
                        </>
                      )}
                      {isAdmin && po.status === "partially_received" && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleCloseShort(po)}
                          title="Close PO (Short Supply)"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Close Short
                        </Button>
                      )}
                      {isAdmin && editable && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openEdit(po)}
                          title="Edit PO"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      {isAdmin &&
                        (po.status === "draft" || po.status === "cancelled") && (
                          <Button
                            variant="destructive"
                            size="sm"
                            onClick={() => setDeleting(po)}
                            title="Delete PO"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* View PO Modal */}
      <Modal
        open={viewing !== null}
        onClose={() => setViewing(null)}
        title={viewing ? `PO ${viewing.po_number}` : ""}
        subtitle={
          viewing
            ? `${viewing.vendor_name} (${viewing.vendor_code}) • Created ${formatDateTime(viewing.created_at)}`
            : undefined
        }
        maxWidthClass="max-w-3xl"
      >
        {viewing && (
          <div className="space-y-3">
            {viewing.notes && (
              <p className="text-sm text-slate-600">Notes: {viewing.notes}</p>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                    <th className="px-3 py-2">SKU</th>
                    <th className="px-3 py-2">Medicine</th>
                    <th className="px-3 py-2 text-right">Ordered</th>
                    <th className="px-3 py-2 text-right">Received</th>
                    <th className="px-3 py-2 text-right">Est. Unit Cost</th>
                    <th className="px-3 py-2 text-right">Est. Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {viewing.items.map((line) => (
                    <tr key={line.id}>
                      <td className="px-3 py-2 font-mono text-xs">{line.sku}</td>
                      <td className="px-3 py-2 font-medium">{line.item_name}</td>
                      <td className="px-3 py-2 text-right">
                        {line.ordered_qty} {line.unit}
                      </td>
                      <td className="px-3 py-2 text-right">
                        {line.received_qty}
                      </td>
                      <td className="px-3 py-2 text-right">
                        {formatCurrency(line.expected_unit_cost)}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold">
                        {formatCurrency(line.line_total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>

      {/* Create / Edit PO Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editing ? `Edit PO: ${editing.po_number}` : "New Purchase Order"
        }
        maxWidthClass="max-w-3xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {formError}
            </div>
          )}

          {!editing && approvedPrs.length > 0 && (
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">
                Link Approved PR (optional — auto-fills medicines)
              </label>
              <select
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                value={requisitionId}
                onChange={(e) => handleSelectPr(e.target.value)}
              >
                <option value="">-- Direct PO (no PR) --</option>
                {approvedPrs.map((pr) => (
                  <option key={pr.id} value={pr.id}>
                    {pr.pr_number} — {pr.requested_by_name} ({pr.items.length}{" "}
                    item{pr.items.length === 1 ? "" : "s"})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">
                Vendor *
              </label>
              <select
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                value={vendorId}
                onChange={(e) => setVendorId(e.target.value)}
                disabled={Boolean(
                  editing?.items.some((i) => i.received_qty > 0)
                )}
                required
              >
                <option value="">Select vendor...</option>
                {vendors.map((v) => (
                  <option key={v.id} value={v.id} disabled={!v.is_active}>
                    {v.name} ({v.code})
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">
                Expected Date
              </label>
              <Input
                type="date"
                value={expectedDate}
                onChange={(e) => setExpectedDate(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">Status</label>
              <select
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                value={statusVal}
                onChange={(e) =>
                  setStatusVal(e.target.value as PurchaseOrderStatus)
                }
              >
                <option value="draft">Draft</option>
                <option value="sent">Sent to Vendor</option>
                {editing && <option value="cancelled">Cancelled</option>}
              </select>
            </div>
            <div className="space-y-1 sm:col-span-3">
              <label className="text-xs font-medium text-slate-600">Notes</label>
              <Input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Delivery instructions"
              />
            </div>
          </div>

          {!editing?.items.some((i) => i.received_qty > 0) && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase text-slate-500">
                  Order Items
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setLines((prev) => {
                      const defaultItemId = items[0] ? String(items[0].id) : "";
                      const match = defaultItemId ? lastPrices[defaultItemId] : undefined;
                      return [
                        ...prev,
                        {
                          item_id: defaultItemId,
                          ordered_qty: "50",
                          expected_unit_cost: match ? match.unit_cost : "0",
                          is_auto_price: true,
                        },
                      ];
                    })
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Item
                </Button>
              </div>
              <div className="hidden sm:grid sm:grid-cols-12 gap-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500 px-0.5">
                <span className="sm:col-span-5">Medicine</span>
                <span className="sm:col-span-3">Order Qty (UOM)</span>
                <span className="sm:col-span-3">Est. Price / Unit (₹)</span>
                <span className="sm:col-span-1" />
              </div>
              {lines.map((line, idx) => {
                const selected = items.find((i) => String(i.id) === line.item_id);
                const lastPrice = line.item_id ? lastPrices[line.item_id] : undefined;
                return (
                  <div
                    key={idx}
                    className="grid gap-2 sm:grid-cols-12 items-start"
                  >
                    <select
                      className="sm:col-span-5 h-10 rounded-md border border-slate-300 bg-white px-3 text-sm"
                      value={line.item_id}
                      onChange={(e) => {
                        const nextItemId = e.target.value;
                        const match = nextItemId ? lastPrices[nextItemId] : undefined;
                        setLines((prev) =>
                          prev.map((l, i) => {
                            if (i !== idx) return l;
                            const canSuggest =
                              l.is_auto_price ||
                              l.expected_unit_cost === "0" ||
                              l.expected_unit_cost === "";
                            if (canSuggest && match) {
                              return {
                                ...l,
                                item_id: nextItemId,
                                expected_unit_cost: match.unit_cost,
                                is_auto_price: true,
                              };
                            }
                            if (l.is_auto_price) {
                              return {
                                ...l,
                                item_id: nextItemId,
                                expected_unit_cost: "0",
                                is_auto_price: false,
                              };
                            }
                            return { ...l, item_id: nextItemId };
                          })
                        );
                      }}
                      required
                    >
                      <option value="">Select medicine...</option>
                      {items.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name} ({item.sku}) • {item.unit}
                        </option>
                      ))}
                    </select>
                    <div className="sm:col-span-3 flex items-center gap-1.5">
                      <Input
                        type="number"
                        min="1"
                        value={line.ordered_qty}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((l, i) =>
                              i === idx ? { ...l, ordered_qty: e.target.value } : l
                            )
                          )
                        }
                        placeholder="Qty"
                        required
                      />
                      <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
                        {selected?.unit ?? "Unit"}
                      </span>
                    </div>
                    <div className="sm:col-span-3 space-y-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-slate-500">₹</span>
                        <Input
                          type="number"
                          step="0.01"
                          min="0"
                          value={line.expected_unit_cost}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((l, i) =>
                                i === idx
                                  ? {
                                      ...l,
                                      expected_unit_cost: e.target.value,
                                      is_auto_price: false,
                                    }
                                  : l
                              )
                            )
                          }
                          placeholder="Price (₹)"
                          required
                        />
                      </div>
                      {lastPrice && (
                        <p
                          className={`text-[11px] pl-4 ${
                            line.is_auto_price
                              ? "font-medium text-emerald-700"
                              : "text-slate-500"
                          }`}
                        >
                          {line.is_auto_price ? "Auto-filled" : "Last"}: ₹
                          {Number(lastPrice.unit_cost).toFixed(2)} ({lastPrice.reference})
                        </p>
                      )}
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="sm:col-span-1 text-red-600 mt-0.5"
                      disabled={lines.length === 1}
                      onClick={() =>
                        setLines((prev) => prev.filter((_, i) => i !== idx))
                      }
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : editing ? "Update PO" : "Create PO"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete PO Confirmation Modal */}
      <Modal
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title="Delete Purchase Order"
        subtitle={deleting?.po_number}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Are you sure you want to delete this Purchase Order? If it was
            created from a PR, that PR will return to Approved status.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeleteConfirm}
              disabled={deletingBusy}
            >
              {deletingBusy ? "Deleting..." : "Delete PO"}
            </Button>
          </div>
        </div>
      </Modal>
    </AppShell>
  );
}
