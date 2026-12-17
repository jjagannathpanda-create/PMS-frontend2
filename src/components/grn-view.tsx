"use client";

import * as React from "react";
import {
  Download,
  Eye,
  FileText,
  Pencil,
  Plus,
  RefreshCw,
  Search,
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
  GoodsReceipt,
  ItemSummary,
  PurchaseOrder,
  StoreInfo,
  User,
  Vendor,
} from "@/lib/types";
import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";

interface GRNDraftLine {
  item_id: string;
  po_item_id: number | null;
  pending_qty: number | null;
  batch_number: string;
  expiry_date: string;
  received_qty: string;
  unit_cost: string;
}

export function GrnView({
  user,
  initialPoId,
}: {
  user: User;
  initialPoId?: number | null;
}) {
  const isAdmin = user.role === "admin";
  const [query, setQuery] = React.useState("");
  const [grns, setGrns] = React.useState<GoodsReceipt[]>([]);
  const [openPos, setOpenPos] = React.useState<PurchaseOrder[]>([]);
  const [vendors, setVendors] = React.useState<Vendor[]>([]);
  const [items, setItems] = React.useState<ItemSummary[]>([]);
  const [stores, setStores] = React.useState<StoreInfo[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [grnFile, setGrnFile] = React.useState<File | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [importSummary, setImportSummary] =
    React.useState<ExcelImportSummary | null>(null);

  const [createOpen, setCreateOpen] = React.useState(false);
  const [selectedPoId, setSelectedPoId] = React.useState("");
  const [storeId, setStoreId] = React.useState("");
  const [vendorId, setVendorId] = React.useState("");
  const [challanNo, setChallanNo] = React.useState("");
  const [receivedDate, setReceivedDate] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [lines, setLines] = React.useState<GRNDraftLine[]>([]);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  const [viewing, setViewing] = React.useState<GoodsReceipt | null>(null);
  const [editing, setEditing] = React.useState<GoodsReceipt | null>(null);
  const [editChallan, setEditChallan] = React.useState("");
  const [editDate, setEditDate] = React.useState("");
  const [editNotes, setEditNotes] = React.useState("");

  const [deleting, setDeleting] = React.useState<GoodsReceipt | null>(null);
  const [deletingBusy, setDeletingBusy] = React.useState(false);
  const prefillHandled = React.useRef(false);

  const loadData = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : "";
      const [grnData, poData, vendorData, itemData, storeData] = await Promise.all([
        apiFetch<GoodsReceipt[]>(`/grn${qs}`),
        apiFetch<PurchaseOrder[]>("/purchase-orders"),
        apiFetch<Vendor[]>("/vendors"),
        apiFetch<ItemSummary[]>("/items"),
        apiFetch<StoreInfo[]>("/stores"),
      ]);
      const receivablePos = poData.filter(
        (po) => po.status === "sent" || po.status === "partially_received"
      );
      setGrns(grnData);
      setOpenPos(receivablePos);
      setVendors(vendorData);
      setItems(itemData);
      setStores(storeData);
      return { receivablePos, vendorData, itemData, storeData };
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load Goods Receipts"
      );
      return null;
    } finally {
      setLoading(false);
    }
  }, [query]);

  const applyPoToForm = React.useCallback(
    (po: PurchaseOrder, availableStores?: StoreInfo[]) => {
      const storeList = availableStores || stores;
      const defaultWh =
        storeList.find((s) => s.code === "WAREHOUSE") || storeList[0];
      setStoreId(defaultWh ? String(defaultWh.id) : "");
      setSelectedPoId(String(po.id));
    setVendorId(String(po.vendor_id));
    setChallanNo("");
    setReceivedDate(new Date().toISOString().slice(0, 10));
    setNotes(`Receipt for ${po.po_number}`);
    setLines(
      po.items
        .filter((l) => l.pending_qty > 0)
        .map((l) => ({
          item_id: String(l.item_id),
          po_item_id: l.id,
          pending_qty: l.pending_qty,
          batch_number: "",
          expiry_date: "",
          received_qty: String(l.pending_qty),
          unit_cost: String(l.expected_unit_cost),
        }))
    );
        setFormError(null);
        setCreateOpen(true);
      },
      [stores]
    );

  React.useEffect(() => {
    loadData().then((loaded) => {
      if (!loaded || !initialPoId || prefillHandled.current) return;
      const targetPo = loaded.receivablePos.find((p) => p.id === initialPoId);
      if (targetPo) {
        prefillHandled.current = true;
        applyPoToForm(targetPo, loaded.storeData);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function openCreate() {
    const activeVendors = vendors.filter((v) => v.is_active);
    const defaultWh = stores.find((s) => s.code === "WAREHOUSE") || stores[0];
    setStoreId(defaultWh ? String(defaultWh.id) : "");
    setSelectedPoId("");
    setVendorId(activeVendors[0] ? String(activeVendors[0].id) : "");
    setChallanNo("");
    setReceivedDate(new Date().toISOString().slice(0, 10));
    setNotes("");
    setLines([
      {
        item_id: items[0] ? String(items[0].id) : "",
        po_item_id: null,
        pending_qty: null,
        batch_number: "",
        expiry_date: "",
        received_qty: "50",
        unit_cost: "0",
      },
    ]);
    setFormError(null);
    setCreateOpen(true);
  }

  function handleSelectPo(nextPoId: string) {
    if (!nextPoId) {
      openCreate();
      return;
    }
    const found = openPos.find((p) => String(p.id) === nextPoId);
    if (found) {
      applyPoToForm(found);
    }
  }

  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!vendorId || !challanNo.trim()) {
      setFormError("Vendor and Vendor Challan / Bill # are required");
      return;
    }
    const parsedLines = lines.map((l) => ({
      item_id: Number(l.item_id),
      po_item_id: l.po_item_id,
      batch_number: l.batch_number.trim(),
      expiry_date: l.expiry_date,
      received_qty: Number(l.received_qty),
      unit_cost: Number(l.unit_cost || 0),
    }));
    if (
      parsedLines.some(
        (l) =>
          !l.item_id ||
          !l.batch_number ||
          !l.expiry_date ||
          !Number.isInteger(l.received_qty) ||
          l.received_qty <= 0 ||
          l.unit_cost < 0
      )
    ) {
      setFormError(
        "Every line requires medicine, batch #, future expiry date, positive qty, and cost"
      );
      return;
    }

    setSaving(true);
    try {
      await apiFetch("/grn", {
        method: "POST",
        body: JSON.stringify({
          vendor_id: Number(vendorId),
          store_id: storeId ? Number(storeId) : null,
          purchase_order_id: selectedPoId ? Number(selectedPoId) : null,
          vendor_challan_no: challanNo.trim(),
          received_date: receivedDate || null,
          notes: notes.trim() || null,
          items: parsedLines,
        }),
      });
      setCreateOpen(false);
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save GRN");
    } finally {
      setSaving(false);
    }
  }

  async function handleEditSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setFormError(null);
    setSaving(true);
    try {
      await apiFetch(`/grn/${editing.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          vendor_challan_no: editChallan.trim(),
          received_date: editDate || null,
          notes: editNotes.trim() || null,
        }),
      });
      setEditing(null);
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to update GRN");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteConfirm() {
    if (!deleting) return;
    setDeletingBusy(true);
    setError(null);
    try {
      await apiFetch(`/grn/${deleting.id}`, { method: "DELETE" });
      setDeleting(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reverse GRN");
      setDeleting(null);
    } finally {
      setDeletingBusy(false);
    }
  }

  async function handleUpload() {
    if (!grnFile) return;
    setUploading(true);
    setError(null);
    setImportSummary(null);
    try {
      const summary = await apiUpload<ExcelImportSummary>("/grn/import", grnFile);
      setImportSummary(summary);
      setGrnFile(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "GRN upload failed");
    } finally {
      setUploading(false);
    }
  }

  return (
    <AppShell
      user={user}
      title="Goods Receipts (GRN)"
      description="Verify physical deliveries against Purchase Orders, record batches & shortages, and add stock to inventory"
      actions={
        <div className="flex items-center gap-2">
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Receive Goods (GRN)
          </Button>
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
              GRN Excel Import: {importSummary.filename}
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

      {/* Excel Bar */}
      <Card>
        <CardContent className="pt-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <a href="/api/proxy/grn/template">
              <Button variant="outline" size="sm">
                <Download className="h-4 w-4" />
                GRN Template .xlsx
              </Button>
            </a>
            <span>
              Open POs awaiting delivery:{" "}
              <strong className="text-slate-900">{openPos.length}</strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Input
              type="file"
              accept=".xlsx"
              onChange={(e) => setGrnFile(e.target.files?.[0] ?? null)}
              className="max-w-xs"
            />
            <Button
              size="sm"
              variant="outline"
              onClick={handleUpload}
              disabled={!grnFile || uploading}
            >
              <Upload className="h-4 w-4" />
              {uploading ? "Uploading..." : "Upload GRN"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* GRN List */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle>Goods Receipt Notes ({grns.length})</CardTitle>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadData();
            }}
            className="flex items-center gap-2"
          >
            <div className="relative w-64">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search GRN #, challan, PO #, vendor..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="pl-9"
              />
            </div>
            <Button type="submit" size="sm" disabled={loading}>
              Search
            </Button>
          </form>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                <th className="px-5 py-3">GRN #</th>
                <th className="px-5 py-3">Vendor</th>
                <th className="px-5 py-3">Challan / Bill #</th>
                <th className="px-5 py-3">PO #</th>
                <th className="px-5 py-3">Qty / Variance</th>
                <th className="px-5 py-3">Received</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!loading && grns.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-slate-500">
                    No Goods Receipts recorded yet.
                  </td>
                </tr>
              )}
              {grns.map((grn) => (
                <tr key={grn.id} className="hover:bg-slate-50">
                  <td className="px-5 py-3 font-medium text-slate-900">
                    <p>{grn.grn_number}</p>
                    <p className="text-xs text-slate-500">
                      By {grn.received_by_name}
                    </p>
                  </td>
                  <td className="px-5 py-3 text-slate-700">
                    {grn.vendor_name}
                  </td>
                  <td className="px-5 py-3 font-mono text-xs text-slate-700">
                    {grn.vendor_challan_no}
                  </td>
                  <td className="px-5 py-3 text-slate-600">
                    <p>{grn.po_number || "Direct"}</p>
                    <p className="text-xs text-slate-500">
                      {grn.store_code === "WAREHOUSE" ? "Indent" : grn.store_name}
                    </p>
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900">
                        {grn.total_received_qty}
                      </span>
                      {grn.has_shortage ? (
                        <Badge variant="warning">
                          Short {grn.total_shortage_qty}
                        </Badge>
                      ) : grn.po_number ? (
                        <Badge variant="default">Matched</Badge>
                      ) : null}
                    </div>
                  </td>
                  <td className="px-5 py-3 text-slate-500">
                    <p>{formatDate(grn.received_date)}</p>
                    <p className="text-xs">{formatDateTime(grn.created_at)}</p>
                  </td>
                  <td className="px-5 py-3 text-right whitespace-nowrap space-x-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setViewing(grn)}
                      title="View GRN items"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </Button>
                    <a
                      href={`/api/proxy/grn/${grn.id}/pdf`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <Button variant="outline" size="sm" title="GRN PDF">
                        <FileText className="h-3.5 w-3.5" />
                      </Button>
                    </a>
                    <a href={`/api/proxy/grn/${grn.id}/export`}>
                      <Button variant="outline" size="sm" title="Export .xlsx">
                        <Download className="h-3.5 w-3.5" />
                      </Button>
                    </a>
                    {isAdmin && (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setEditing(grn);
                            setEditChallan(grn.vendor_challan_no);
                            setEditDate(grn.received_date);
                            setEditNotes(grn.notes ?? "");
                            setFormError(null);
                          }}
                          title="Edit challan / notes"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => setDeleting(grn)}
                          title="Reverse & delete GRN"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Create GRN Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Receive Goods (GRN)"
        subtitle="Adds verified batches into Stock Batches and logs stock_in events"
        maxWidthClass="max-w-4xl"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          {formError && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {formError}
            </div>
          )}

          {openPos.length > 0 && (
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">
                Link Sent / Open Purchase Order (recommended)
              </label>
              <select
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                value={selectedPoId}
                onChange={(e) => handleSelectPo(e.target.value)}
              >
                <option value="">-- Direct Delivery (No PO) --</option>
                {openPos.map((po) => (
                  <option key={po.id} value={po.id}>
                    {po.po_number} — {po.vendor_name} ({po.status.replace("_", " ")})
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
                disabled={selectedPoId !== ""}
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
                Vendor Challan / Bill # *
              </label>
              <Input
                value={challanNo}
                onChange={(e) => setChallanNo(e.target.value)}
                placeholder="e.g. CH-2026-01"
                required
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">
                Received Date *
              </label>
              <Input
                type="date"
                value={receivedDate}
                onChange={(e) => setReceivedDate(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">
                Receive Into Store *
              </label>
              <select
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                value={storeId}
                onChange={(e) => setStoreId(e.target.value)}
                required
              >
                {stores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code === "WAREHOUSE" ? "Indent" : s.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1 sm:col-span-2">
              <label className="text-xs font-medium text-slate-600">Notes</label>
              <Input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Delivery remarks or shortage note"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase text-slate-500">
                Received Batches
              </p>
              {selectedPoId === "" && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setLines((prev) => [
                      ...prev,
                      {
                        item_id: items[0] ? String(items[0].id) : "",
                        po_item_id: null,
                        pending_qty: null,
                        batch_number: "",
                        expiry_date: "",
                        received_qty: "50",
                        unit_cost: "0",
                      },
                    ])
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Batch Line
                </Button>
              )}
            </div>
            <div className="hidden sm:grid sm:grid-cols-12 gap-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500 px-0.5">
              <span className="sm:col-span-3">Medicine</span>
              <span className="sm:col-span-2">Batch #</span>
              <span className="sm:col-span-2">Expiry Date</span>
              <span className="sm:col-span-2">Received Qty (UOM)</span>
              <span className="sm:col-span-2">Unit Price (₹)</span>
              <span className="sm:col-span-1" />
            </div>
            {lines.map((line, idx) => {
              const selected = items.find((i) => String(i.id) === line.item_id);
              return (
                <div
                  key={idx}
                  className="grid gap-2 sm:grid-cols-12 items-center"
                >
                  <div className="sm:col-span-3">
                    <select
                      className="h-10 w-full rounded-md border border-slate-300 bg-white px-2 text-sm"
                      value={line.item_id}
                      disabled={selectedPoId !== ""}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((l, i) =>
                            i === idx ? { ...l, item_id: e.target.value } : l
                          )
                        )
                      }
                      required
                    >
                      <option value="">Medicine...</option>
                      {items.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name} ({item.sku}) • {item.unit}
                        </option>
                      ))}
                    </select>
                    {line.pending_qty !== null && (
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        PO Pending: {line.pending_qty} {selected?.unit ?? ""}
                      </p>
                    )}
                  </div>
                  <Input
                    className="sm:col-span-2"
                    placeholder="Batch #"
                    value={line.batch_number}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((l, i) =>
                          i === idx ? { ...l, batch_number: e.target.value } : l
                        )
                      )
                    }
                    required
                  />
                  <Input
                    type="date"
                    className="sm:col-span-2"
                    value={line.expiry_date}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((l, i) =>
                          i === idx ? { ...l, expiry_date: e.target.value } : l
                        )
                      )
                    }
                    required
                  />
                  <div className="sm:col-span-2 flex items-center gap-1.5">
                    <Input
                      type="number"
                      min="1"
                      max={line.pending_qty ?? undefined}
                      placeholder="Qty"
                      value={line.received_qty}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((l, i) =>
                            i === idx ? { ...l, received_qty: e.target.value } : l
                          )
                        )
                      }
                      required
                    />
                    <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
                      {selected?.unit ?? "Unit"}
                    </span>
                  </div>
                  <div className="sm:col-span-2 flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-slate-500">₹</span>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="Price ₹"
                      value={line.unit_cost}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((l, i) =>
                            i === idx ? { ...l, unit_cost: e.target.value } : l
                          )
                        )
                      }
                      required
                    />
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="sm:col-span-1 text-red-600"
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

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCreateOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Receiving..." : "Confirm & Add Stock"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* View GRN Modal */}
      <Modal
        open={viewing !== null}
        onClose={() => setViewing(null)}
        title={viewing ? `GRN ${viewing.grn_number}` : ""}
        subtitle={
          viewing
            ? `${viewing.vendor_name} • Challan: ${viewing.vendor_challan_no}${viewing.po_number ? ` • PO: ${viewing.po_number}` : ""}`
            : undefined
        }
        maxWidthClass="max-w-3xl"
      >
        {viewing && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                  <th className="px-3 py-2">Medicine</th>
                  <th className="px-3 py-2">Batch #</th>
                  <th className="px-3 py-2">Expiry</th>
                  <th className="px-3 py-2 text-right">PO Pending</th>
                  <th className="px-3 py-2 text-right">Received</th>
                  <th className="px-3 py-2 text-right">Short</th>
                  <th className="px-3 py-2 text-right">Est. Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {viewing.items.map((line) => (
                  <tr key={line.id}>
                    <td className="px-3 py-2 font-medium">{line.item_name}</td>
                    <td className="px-3 py-2 font-mono text-xs">
                      {line.batch_number}
                    </td>
                    <td className="px-3 py-2">{formatDate(line.expiry_date)}</td>
                    <td className="px-3 py-2 text-right">
                      {line.ordered_qty !== null ? line.ordered_qty : "—"}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold">
                      {line.received_qty}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {line.shortage_qty > 0 ? (
                        <Badge variant="warning">{line.shortage_qty}</Badge>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {formatCurrency(line.unit_cost)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>

      {/* Edit GRN Metadata Modal */}
      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={`Edit GRN: ${editing?.grn_number ?? ""}`}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleEditSubmit} className="space-y-4">
          {formError && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {formError}
            </div>
          )}
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-600">
              Vendor Challan / Bill # *
            </label>
            <Input
              value={editChallan}
              onChange={(e) => setEditChallan(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-600">
              Received Date *
            </label>
            <Input
              type="date"
              value={editDate}
              onChange={(e) => setEditDate(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-600">Notes</label>
            <Input
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditing(null)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Reverse / Delete GRN Confirmation Modal */}
      <Modal
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title="Reverse & Delete GRN"
        subtitle={deleting?.grn_number}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            This removes the received quantities from Stock Batches and resets
            the linked PO progress. It is only allowed if none of the received
            stock has been sold yet.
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
              {deletingBusy ? "Reversing..." : "Reverse GRN"}
            </Button>
          </div>
        </div>
      </Modal>
    </AppShell>
  );
}
