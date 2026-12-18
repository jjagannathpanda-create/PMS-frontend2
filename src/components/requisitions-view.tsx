"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Check,
  Download,
  Eye,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  apiFetch,
  apiUpload,
  formatDate,
  formatDateTime,
} from "@/lib/client-api";
import type {
  ExcelImportSummary,
  ItemSummary,
  PurchaseRequisition,
  RequisitionStatus,
  User,
} from "@/lib/types";
import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";

function statusVariant(status: RequisitionStatus) {
  if (status === "approved" || status === "converted") return "default" as const;
  if (status === "rejected") return "destructive" as const;
  return "warning" as const;
}

export function RequisitionsView({ user }: { user: User }) {
  const router = useRouter();
  const isAdmin = user.role === "admin";
  const [query, setQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("");
  const [requisitions, setRequisitions] = React.useState<PurchaseRequisition[]>(
    []
  );
  const [items, setItems] = React.useState<ItemSummary[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [prFile, setPrFile] = React.useState<File | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [importSummary, setImportSummary] =
    React.useState<ExcelImportSummary | null>(null);

  const [viewing, setViewing] = React.useState<PurchaseRequisition | null>(null);

  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<PurchaseRequisition | null>(null);
  const [neededBy, setNeededBy] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [prItemSearch, setPrItemSearch] = React.useState("");
  const [lines, setLines] = React.useState<
    Array<{ item_id: string; requested_qty: string; notes: string }>
  >([]);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  const [rejectTarget, setRejectTarget] =
    React.useState<PurchaseRequisition | null>(null);
  const [rejectReason, setRejectReason] = React.useState("");

  const [deleting, setDeleting] = React.useState<PurchaseRequisition | null>(
    null
  );
  const [deletingBusy, setDeletingBusy] = React.useState(false);

  const loadData = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (statusFilter) params.set("status", statusFilter);
      const qs = params.toString() ? `?${params.toString()}` : "";

      const [prData, itemsData] = await Promise.all([
        apiFetch<PurchaseRequisition[]>(`/requisitions${qs}`),
        apiFetch<ItemSummary[]>("/items"),
      ]);
      setRequisitions(prData);
      setItems(itemsData);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load PR requests"
      );
    } finally {
      setLoading(false);
    }
  }, [query, statusFilter]);

  React.useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredItemsForPr = React.useMemo(() => {
    const q = prItemSearch.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        (item.generic_name ?? "").toLowerCase().includes(q)
    );
  }, [items, prItemSearch]);

  function openCreate() {
    setEditing(null);
    setFormError(null);
    setNeededBy("");
    setNotes("");
    setPrItemSearch("");
    setLines([
      {
        item_id: "",
        requested_qty: "20",
        notes: "",
      },
    ]);
    setModalOpen(true);
  }

  function openEdit(pr: PurchaseRequisition) {
    setEditing(pr);
    setFormError(null);
    setNeededBy(pr.needed_by ?? "");
    setNotes(pr.notes ?? "");
    setPrItemSearch("");
    setLines(
      pr.items.map((line) => ({
        item_id: String(line.item_id),
        requested_qty: String(line.requested_qty),
        notes: line.notes ?? "",
      }))
    );
    setModalOpen(true);
  }

  function addSearchedMedicineToPr(item: ItemSummary) {
    const itemIdStr = String(item.id);
    setLines((prev) => {
      if (prev.some((l) => l.item_id === itemIdStr)) {
        return prev;
      }
      const emptyIdx = prev.findIndex((l) => !l.item_id);
      if (emptyIdx !== -1) {
        return prev.map((l, idx) =>
          idx === emptyIdx ? { ...l, item_id: itemIdStr } : l
        );
      }
      return [...prev, { item_id: itemIdStr, requested_qty: "20", notes: "" }];
    });
    setPrItemSearch("");
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const parsedLines = lines.map((line) => ({
      item_id: Number(line.item_id),
      requested_qty: Number(line.requested_qty),
      notes: line.notes.trim() || null,
    }));
    if (
      parsedLines.some(
        (l) =>
          !l.item_id ||
          !Number.isInteger(l.requested_qty) ||
          l.requested_qty <= 0
      )
    ) {
      setFormError(
        "Every line requires a medicine and a positive whole-number quantity"
      );
      return;
    }

    setSaving(true);
    try {
      const payload = {
        needed_by: neededBy || null,
        notes: notes.trim() || null,
        items: parsedLines,
      };
      if (editing) {
        await apiFetch(`/requisitions/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch("/requisitions", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Failed to save PR request"
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleGenerateLowStock() {
    setError(null);
    try {
      await apiFetch("/requisitions/from-low-stock", { method: "POST" });
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to generate low-stock PR"
      );
    }
  }

  async function handleUpload() {
    if (!prFile) return;
    setUploading(true);
    setError(null);
    setImportSummary(null);
    try {
      const summary = await apiUpload<ExcelImportSummary>(
        "/requisitions/import",
        prFile
      );
      setImportSummary(summary);
      setPrFile(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "PR upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function handleApprove(pr: PurchaseRequisition) {
    setError(null);
    try {
      await apiFetch(`/requisitions/${pr.id}/approve`, { method: "POST" });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to approve PR");
    }
  }

  async function handleRejectSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!rejectTarget) return;
    setError(null);
    try {
      await apiFetch(`/requisitions/${rejectTarget.id}/reject`, {
        method: "POST",
        body: JSON.stringify({ reason: rejectReason }),
      });
      setRejectTarget(null);
      setRejectReason("");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reject PR");
    }
  }

  async function handleDeleteConfirm() {
    if (!deleting) return;
    setDeletingBusy(true);
    setError(null);
    try {
      await apiFetch(`/requisitions/${deleting.id}`, { method: "DELETE" });
      setDeleting(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete PR");
      setDeleting(null);
    } finally {
      setDeletingBusy(false);
    }
  }

  return (
    <AppShell
      user={user}
      title="PR Requests (Purchase Requisitions)"
      description="Pharmacists submit stock requests; Admins review and approve or reject them"
      actions={
        <div className="flex items-center gap-2">
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            New PR Request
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
              PR Excel Import: {importSummary.filename}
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
              <Badge variant="default">
                Imported: {importSummary.inserted}
              </Badge>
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

      {/* Quick Actions & Excel Bar */}
      <Card>
        <CardContent className="pt-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={handleGenerateLowStock}>
              <Sparkles className="h-4 w-4 text-amber-600" />
              Auto-Create from Low Stock
            </Button>
            <a href="/api/proxy/requisitions/template">
              <Button variant="outline" size="sm">
                <Download className="h-4 w-4" />
                Blank PR .xlsx
              </Button>
            </a>
            <a href="/api/proxy/requisitions/template?from_low_stock=true">
              <Button variant="outline" size="sm">
                <Download className="h-4 w-4" />
                Low-Stock PR .xlsx
              </Button>
            </a>
          </div>
          <div className="flex items-center gap-2">
            <Input
              type="file"
              accept=".xlsx"
              onChange={(e) => setPrFile(e.target.files?.[0] ?? null)}
              className="max-w-xs"
            />
            <Button
              size="sm"
              variant="outline"
              onClick={handleUpload}
              disabled={!prFile || uploading}
            >
              <Upload className="h-4 w-4" />
              {uploading ? "Uploading..." : "Upload PR"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Filter + Table */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle>Requisitions ({requisitions.length})</CardTitle>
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
                placeholder="Search PR # or notes..."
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
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="converted">Converted</option>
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
                <th className="px-5 py-3">PR #</th>
                <th className="px-5 py-3">Requested By</th>
                <th className="px-5 py-3">Items</th>
                <th className="px-5 py-3">Needed By</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Created</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!loading && requisitions.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-8 text-center text-slate-500"
                  >
                    No purchase requisitions found.
                  </td>
                </tr>
              )}
              {requisitions.map((pr) => (
                <tr key={pr.id} className="hover:bg-slate-50">
                  <td className="px-5 py-3 font-medium text-slate-900">
                    <p>{pr.pr_number}</p>
                    {pr.notes && (
                      <p className="text-xs text-slate-500 truncate max-w-xs">
                        {pr.notes}
                      </p>
                    )}
                  </td>
                  <td className="px-5 py-3 text-slate-700">
                    {pr.requested_by_name}
                  </td>
                  <td className="px-5 py-3 text-xs text-slate-600">
                    {pr.items
                      .slice(0, 3)
                      .map((i) => `${i.item_name} × ${i.requested_qty}`)
                      .join(", ")}
                    {pr.items.length > 3 ? ` +${pr.items.length - 3} more` : ""}
                  </td>
                  <td className="px-5 py-3 text-slate-600">
                    {formatDate(pr.needed_by)}
                  </td>
                  <td className="px-5 py-3">
                    <Badge variant={statusVariant(pr.status)} className="uppercase">
                      {pr.status}
                    </Badge>
                    {pr.approved_by_name && pr.status === "approved" && (
                      <p className="mt-1 text-xs text-slate-500">
                        By {pr.approved_by_name}
                      </p>
                    )}
                    {pr.rejection_reason && (
                      <p className="mt-1 text-xs text-red-600">
                        {pr.rejection_reason}
                      </p>
                    )}
                  </td>
                  <td className="px-5 py-3 text-slate-500">
                    {formatDateTime(pr.created_at)}
                  </td>
                  <td className="px-5 py-3 text-right whitespace-nowrap space-x-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setViewing(pr)}
                      title="View lines"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </Button>
                    <a href={`/api/proxy/requisitions/${pr.id}/export`}>
                      <Button variant="outline" size="sm" title="Export .xlsx">
                        <Download className="h-3.5 w-3.5" />
                      </Button>
                    </a>
                    {pr.status === "pending" && (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openEdit(pr)}
                          title="Edit PR"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        {isAdmin && (
                          <>
                            <Button
                              size="sm"
                              onClick={() => handleApprove(pr)}
                              title="Approve PR"
                            >
                              <Check className="h-3.5 w-3.5" />
                              Approve
                            </Button>
                            <Button
                              variant="destructive"
                              size="sm"
                              onClick={() => {
                                setRejectTarget(pr);
                                setRejectReason("");
                              }}
                              title="Reject PR"
                            >
                              <X className="h-3.5 w-3.5" />
                            </Button>
                          </>
                        )}
                      </>
                    )}
                    {isAdmin && pr.status === "approved" && (
                      <Button
                        size="sm"
                        onClick={() =>
                          router.push(`/purchase-orders?pr_id=${pr.id}`)
                        }
                      >
                        Generate PO
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    {(pr.status === "pending" || pr.status === "rejected") && (
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => setDeleting(pr)}
                        title="Delete PR"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* View PR Modal */}
      <Modal
        open={viewing !== null}
        onClose={() => setViewing(null)}
        title={viewing ? `PR ${viewing.pr_number}` : ""}
        subtitle={
          viewing
            ? `Requested by ${viewing.requested_by_name} • Status: ${viewing.status.toUpperCase()}`
            : undefined
        }
        maxWidthClass="max-w-2xl"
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
                    <th className="px-3 py-2 text-right">Requested Qty</th>
                    <th className="px-3 py-2">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {viewing.items.map((line) => (
                    <tr key={line.id}>
                      <td className="px-3 py-2 font-mono text-xs">{line.sku}</td>
                      <td className="px-3 py-2 font-medium">{line.item_name}</td>
                      <td className="px-3 py-2 text-right font-semibold">
                        {line.requested_qty} {line.unit}
                      </td>
                      <td className="px-3 py-2 text-slate-500">
                        {line.notes || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>

      {/* Create / Edit PR Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit PR: ${editing.pr_number}` : "New PR Request"}
        maxWidthClass="max-w-3xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {formError}
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">
                Needed By Date
              </label>
              <Input
                type="date"
                value={neededBy}
                onChange={(e) => setNeededBy(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">Notes</label>
              <Input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Urgent weekend stock"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase text-slate-500">
                Medicines Requested
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setLines((prev) => [
                    ...prev,
                    {
                      item_id: "",
                      requested_qty: "10",
                      notes: "",
                    },
                  ])
                }
              >
                <Plus className="h-3.5 w-3.5" />
                Add Line
              </Button>
            </div>

            <div className="space-y-1.5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  value={prItemSearch}
                  onChange={(e) => setPrItemSearch(e.target.value)}
                  placeholder="Search medicine by name, SKU, or generic..."
                  className="pl-9 pr-16"
                />
                {prItemSearch && (
                  <button
                    type="button"
                    onClick={() => setPrItemSearch("")}
                    className="absolute right-2.5 top-2 text-xs font-medium text-slate-500 hover:text-slate-800"
                  >
                    Clear
                  </button>
                )}
              </div>

              {prItemSearch.trim() !== "" && (
                <div className="max-h-44 overflow-y-auto rounded-md border border-slate-200 bg-slate-50 divide-y divide-slate-200">
                  {filteredItemsForPr.length === 0 ? (
                    <p className="px-3 py-2 text-xs text-slate-500">
                      No medicines match &ldquo;{prItemSearch.trim()}&rdquo;.
                    </p>
                  ) : (
                    filteredItemsForPr.slice(0, 12).map((item) => {
                      const alreadyAdded = lines.some(
                        (l) => l.item_id === String(item.id)
                      );
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => addSearchedMedicineToPr(item)}
                          className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-white"
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 truncate">
                              {item.name}{" "}
                              <span className="font-mono text-slate-500">
                                ({item.sku})
                              </span>
                            </p>
                            {item.generic_name && (
                              <p className="text-[11px] text-slate-500 truncate">
                                {item.generic_name}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-medium text-slate-700">
                              {item.unit}
                            </span>
                            <span
                              className={
                                item.total_stock > 0
                                  ? "font-semibold text-emerald-700"
                                  : "text-slate-400"
                              }
                            >
                              Stock: {item.total_stock}
                            </span>
                            <span
                              className={`font-semibold ${
                                alreadyAdded ? "text-emerald-700" : "text-blue-700"
                              }`}
                            >
                              {alreadyAdded ? "Added" : "+ Add"}
                            </span>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            <div className="hidden sm:grid sm:grid-cols-12 gap-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500 px-0.5">
              <span className="sm:col-span-5">Medicine</span>
              <span className="sm:col-span-3">Demand Qty (UOM)</span>
              <span className="sm:col-span-3">Line Note</span>
              <span className="sm:col-span-1" />
            </div>
            {lines.map((line, idx) => {
              const selected = items.find((i) => String(i.id) === line.item_id);
              const dropdownItems =
                selected &&
                !filteredItemsForPr.some((item) => item.id === selected.id)
                  ? [selected, ...filteredItemsForPr]
                  : filteredItemsForPr;
              return (
                <div key={idx} className="grid gap-2 sm:grid-cols-12 items-center">
                  <select
                    className="sm:col-span-5 h-10 rounded-md border border-slate-300 bg-white px-3 text-sm"
                    value={line.item_id}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((l, i) =>
                          i === idx ? { ...l, item_id: e.target.value } : l
                        )
                      )
                    }
                    required
                  >
                    <option value="">Select medicine...</option>
                    {dropdownItems.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name} ({item.sku}) • {item.unit} • Stock: {item.total_stock}
                      </option>
                    ))}
                  </select>
                  <div className="sm:col-span-3 flex items-center gap-1.5">
                    <Input
                      type="number"
                      min="1"
                      value={line.requested_qty}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((l, i) =>
                            i === idx ? { ...l, requested_qty: e.target.value } : l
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
                  <Input
                    className="sm:col-span-3"
                    value={line.notes}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((l, i) =>
                          i === idx ? { ...l, notes: e.target.value } : l
                        )
                      )
                    }
                    placeholder="Line note"
                  />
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
              onClick={() => setModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : editing ? "Update PR" : "Submit PR"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Reject PR Modal */}
      <Modal
        open={rejectTarget !== null}
        onClose={() => setRejectTarget(null)}
        title={`Reject ${rejectTarget?.pr_number ?? ""}`}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleRejectSubmit} className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-600">
              Rejection Reason *
            </label>
            <Input
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g. Sufficient stock in warehouse"
              minLength={2}
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setRejectTarget(null)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="destructive">
              Reject PR
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete PR Confirmation Modal */}
      <Modal
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title="Delete Purchase Requisition"
        subtitle={deleting?.pr_number}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Are you sure you want to delete this Purchase Requisition?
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
              {deletingBusy ? "Deleting..." : "Delete PR"}
            </Button>
          </div>
        </div>
      </Modal>
    </AppShell>
  );
}
