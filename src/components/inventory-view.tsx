"use client";

import * as React from "react";
import {
  AlertTriangle,
  ClipboardPlus,
  Clock,
  Download,
  FileSpreadsheet,
  Layers,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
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
  ImportLog,
  ItemDetail,
  ItemSummary,
  StockAlertsResponse,
  StockBatch,
  User,
} from "@/lib/types";
import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";

type TabKey = "catalog" | "alerts" | "imports";
type StoreFilter = "all" | "PHARMACY" | "WAREHOUSE";

const STANDARD_UOM_OPTIONS = [
  "Strip",
  "Box",
  "Tablet",
  "Capsule",
  "Pen",
  "Bottle",
  "Vial",
  "Ampoule",
  "Tube",
  "Sachet",
  "Syrup",
  "Drop",
  "Inhaler",
  "ml",
  "g",
  "mg",
  "Unit",
];

export function InventoryView({ user }: { user: User }) {
  const isAdmin = user.role === "admin";
  const [tab, setTab] = React.useState<TabKey>("catalog");
  const [storeFilter, setStoreFilter] = React.useState<StoreFilter>("all");

  const [query, setQuery] = React.useState("");
  const [items, setItems] = React.useState<ItemSummary[]>([]);
  const [alerts, setAlerts] = React.useState<StockAlertsResponse | null>(null);
  const [logs, setLogs] = React.useState<ImportLog[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [selectedItem, setSelectedItem] = React.useState<ItemDetail | null>(null);
  const [detailLoading, setDetailLoading] = React.useState(false);

  const [adjustTarget, setAdjustTarget] = React.useState<{
    batch: StockBatch;
    mode: "adjustment" | "expired_disposal";
  } | null>(null);
  const [adjustDelta, setAdjustDelta] = React.useState("");
  const [adjustNotes, setAdjustNotes] = React.useState("");
  const [adjustError, setAdjustError] = React.useState<string | null>(null);
  const [adjustSaving, setAdjustSaving] = React.useState(false);

  const [itemFile, setItemFile] = React.useState<File | null>(null);
  const [stockFile, setStockFile] = React.useState<File | null>(null);
  const [uploadingType, setUploadingType] = React.useState<
    "items" | "stock" | null
  >(null);
  const [importSummary, setImportSummary] =
    React.useState<ExcelImportSummary | null>(null);

  const [itemModalOpen, setItemModalOpen] = React.useState(false);
  const [editingItem, setEditingItem] = React.useState<ItemSummary | null>(null);
  const [customUomMode, setCustomUomMode] = React.useState(false);
  const [itemForm, setItemForm] = React.useState({
    sku: "",
    name: "",
    generic_name: "",
    category: "",
    manufacturer: "",
    unit: "Strip",
    mrp: "",
    sale_price: "",
    tax_percent: "0",
    reorder_level: "10",
  });
  const [itemFormError, setItemFormError] = React.useState<string | null>(null);
  const [savingItem, setSavingItem] = React.useState(false);

  const [deletingItem, setDeletingItem] = React.useState<ItemSummary | null>(
    null
  );
  const [deletingLoading, setDeletingLoading] = React.useState(false);
  const [prSuccessMsg, setPrSuccessMsg] = React.useState<string | null>(null);
  const [creatingPr, setCreatingPr] = React.useState(false);

  const loadCatalog = React.useCallback(
    async (search: string, nextStore: StoreFilter = storeFilter) => {
      const params = new URLSearchParams();
      if (search.trim()) params.set("q", search.trim());
      if (nextStore !== "all") params.set("store_code", nextStore);
      const qs = params.toString();
      const data = await apiFetch<ItemSummary[]>(`/items${qs ? `?${qs}` : ""}`);
      setItems(data);
    },
    [storeFilter]
  );

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const tasks: Promise<unknown>[] = [
        loadCatalog(query),
        apiFetch<StockAlertsResponse>("/stock/alerts?days=30").then(setAlerts),
      ];
      if (isAdmin) {
        tasks.push(
          apiFetch<ImportLog[]>("/imports/logs?limit=25").then(setLogs)
        );
      }
      await Promise.all(tasks);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load inventory data"
      );
    } finally {
      setLoading(false);
    }
  }, [isAdmin, loadCatalog, query]);

  React.useEffect(() => {
    loadAll();
    // Initial load; subsequent search uses handleSearch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await loadCatalog(query);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search failed");
    } finally {
      setLoading(false);
    }
  }

  async function openBatches(itemId: number) {
    setDetailLoading(true);
    setAdjustTarget(null);
    setAdjustError(null);
    try {
      const detail = await apiFetch<ItemDetail>(`/items/${itemId}`);
      setSelectedItem(detail);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load batch details"
      );
    } finally {
      setDetailLoading(false);
    }
  }

  function startAdjust(
    batch: StockBatch,
    mode: "adjustment" | "expired_disposal"
  ) {
    setAdjustError(null);
    setAdjustTarget({ batch, mode });
    setAdjustDelta(mode === "expired_disposal" ? String(batch.quantity) : "");
    setAdjustNotes(
      mode === "expired_disposal" ? "Expired batch disposal" : ""
    );
  }

  async function handleAdjustSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!adjustTarget || !selectedItem) return;
    setAdjustError(null);

    const trimmedNotes = adjustNotes.trim();
    if (trimmedNotes.length < 2) {
      setAdjustError("Please enter a reason note (min 2 characters)");
      return;
    }

    const parsedDelta = Number(adjustDelta);
    if (!Number.isInteger(parsedDelta) || parsedDelta === 0) {
      setAdjustError("Enter a valid non-zero whole number quantity");
      return;
    }
    if (adjustTarget.mode === "expired_disposal" && parsedDelta <= 0) {
      setAdjustError("Disposal quantity must be greater than 0");
      return;
    }

    setAdjustSaving(true);
    try {
      await apiFetch<StockBatch>("/stock/adjust", {
        method: "POST",
        body: JSON.stringify({
          batch_id: adjustTarget.batch.id,
          mode: adjustTarget.mode,
          quantity_delta: parsedDelta,
          notes: trimmedNotes,
        }),
      });
      setAdjustTarget(null);
      const [updatedItem] = await Promise.all([
        apiFetch<ItemDetail>(`/items/${selectedItem.id}`),
        loadAll(),
      ]);
      setSelectedItem(updatedItem);
    } catch (err) {
      setAdjustError(
        err instanceof Error ? err.message : "Failed to update batch stock"
      );
    } finally {
      setAdjustSaving(false);
    }
  }

  async function handleUpload(kind: "items" | "stock") {
    const file = kind === "items" ? itemFile : stockFile;
    if (!file) return;

    setUploadingType(kind);
    setError(null);
    setImportSummary(null);
    try {
      const endpoint = kind === "items" ? "/items/import" : "/stock/import";
      const summary = await apiUpload<ExcelImportSummary>(endpoint, file);
      setImportSummary(summary);
      if (kind === "items") setItemFile(null);
      else setStockFile(null);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Excel upload failed");
    } finally {
      setUploadingType(null);
    }
  }

  function openCreateItemModal() {
    setEditingItem(null);
    setCustomUomMode(false);
    setItemFormError(null);
    setItemForm({
      sku: "",
      name: "",
      generic_name: "",
      category: "",
      manufacturer: "",
      unit: "Strip",
      mrp: "",
      sale_price: "",
      tax_percent: "0",
      reorder_level: "10",
    });
    setItemModalOpen(true);
  }

  function openEditItemModal(item: ItemSummary) {
    setEditingItem(item);
    setCustomUomMode(!STANDARD_UOM_OPTIONS.includes(item.unit));
    setItemFormError(null);
    setItemForm({
      sku: item.sku,
      name: item.name,
      generic_name: item.generic_name ?? "",
      category: item.category ?? "",
      manufacturer: item.manufacturer ?? "",
      unit: item.unit,
      mrp: String(item.mrp),
      sale_price: String(item.sale_price),
      tax_percent: String(item.tax_percent),
      reorder_level: String(item.reorder_level),
    });
    setItemModalOpen(true);
  }

  async function handleSaveItem(e: React.FormEvent) {
    e.preventDefault();
    setItemFormError(null);
    const mrpVal = Number(itemForm.mrp);
    const saleVal = Number(itemForm.sale_price);
    const taxVal = Number(itemForm.tax_percent || 0);
    const reorderVal = Number(itemForm.reorder_level || 0);
    if (!Number.isFinite(mrpVal) || mrpVal <= 0) {
      setItemFormError("MRP must be greater than 0");
      return;
    }
    if (!Number.isFinite(saleVal) || saleVal <= 0) {
      setItemFormError("Sale price must be greater than 0");
      return;
    }
    if (!Number.isFinite(taxVal) || taxVal < 0 || taxVal > 100) {
      setItemFormError("Tax % must be between 0 and 100");
      return;
    }
    if (!Number.isInteger(reorderVal) || reorderVal < 0) {
      setItemFormError("Reorder level must be 0 or greater");
      return;
    }

    setSavingItem(true);
    try {
      const payload = {
        sku: itemForm.sku.trim(),
        name: itemForm.name.trim(),
        generic_name: itemForm.generic_name.trim() || null,
        category: itemForm.category.trim() || null,
        manufacturer: itemForm.manufacturer.trim() || null,
        unit: itemForm.unit.trim() || "Strip",
        mrp: mrpVal,
        sale_price: saleVal,
        tax_percent: taxVal,
        reorder_level: reorderVal,
      };
      if (editingItem) {
        await apiFetch<ItemSummary>(`/items/${editingItem.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch<ItemSummary>("/items", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
      setItemModalOpen(false);
      await loadAll();
    } catch (err) {
      setItemFormError(
        err instanceof Error ? err.message : "Failed to save medicine"
      );
    } finally {
      setSavingItem(false);
    }
  }

  async function handleDeleteItem() {
    if (!deletingItem) return;
    setDeletingLoading(true);
    setError(null);
    try {
      await apiFetch<void>(`/items/${deletingItem.id}`, { method: "DELETE" });
      setDeletingItem(null);
      await loadAll();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to delete medicine"
      );
      setDeletingItem(null);
    } finally {
      setDeletingLoading(false);
    }
  }

  async function handleCreateLowStockPR() {
    setCreatingPr(true);
    setError(null);
    setPrSuccessMsg(null);
    try {
      const created = await apiFetch<{ pr_number: string }>(
        "/requisitions/from-low-stock",
        { method: "POST" }
      );
      setPrSuccessMsg(
        `Created ${created.pr_number} from low-stock items.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to create PR request"
      );
    } finally {
      setCreatingPr(false);
    }
  }

  const todayIso = new Date().toISOString().slice(0, 10);
  const totalAlertCount = alerts
    ? alerts.low_stock_items.length +
      alerts.expiring_soon_batches.length +
      alerts.expired_batches.length
    : 0;

  return (
    <AppShell
      user={user}
      title="Item Master"
      description="Search medicines, inspect FEFO batches, and manage Excel stock imports"
      actions={
        <div className="flex items-center gap-2">
          {isAdmin && (
            <Button size="sm" onClick={openCreateItemModal}>
              <Plus className="h-4 w-4" />
              Add Medicine
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={loadAll}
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
      {prSuccessMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {prSuccessMsg} View it under <strong>PR Requests</strong> in the sidebar.
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <Button
          variant={tab === "catalog" ? "default" : "outline"}
          size="sm"
          onClick={() => setTab("catalog")}
        >
          <Layers className="h-4 w-4" />
          Medicine Catalog ({items.length})
        </Button>
        <Button
          variant={tab === "alerts" ? "default" : "outline"}
          size="sm"
          onClick={() => setTab("alerts")}
        >
          <AlertTriangle className="h-4 w-4" />
          Stock & Expiry Alerts ({totalAlertCount})
        </Button>
        {isAdmin && (
          <Button
            variant={tab === "imports" ? "default" : "outline"}
            size="sm"
            onClick={() => setTab("imports")}
          >
            <FileSpreadsheet className="h-4 w-4" />
            Excel Import & Logs
          </Button>
        )}
      </div>

      {/* Catalog Tab */}
      {tab === "catalog" && (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-2">
              <CardTitle>Item Master & Live Non-Expired Stock</CardTitle>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ["all", "All Stores"],
                    ["PHARMACY", "Pharmacy Store"],
                    ["WAREHOUSE", "Indent"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={async () => {
                      setStoreFilter(key);
                      setLoading(true);
                      try {
                        await loadCatalog(query, key);
                      } finally {
                        setLoading(false);
                      }
                    }}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                      storeFilter === key
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <form
              onSubmit={handleSearch}
              className="flex w-full sm:w-auto items-center gap-2"
            >
              <div className="relative flex-1 sm:w-72">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  placeholder="Search SKU, name, or generic..."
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
                <tr className="border-b bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-3">SKU</th>
                  <th className="px-5 py-3">Medicine</th>
                  <th className="px-5 py-3">UOM</th>
                  <th className="px-5 py-3 text-right">Sale Price</th>
                  <th className="px-5 py-3 text-right">Tax %</th>
                  <th className="px-5 py-3 text-right">Stock</th>
                  <th className="px-5 py-3">Earliest Expiry</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {!loading && items.length === 0 && (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-5 py-8 text-center text-slate-500"
                    >
                      No medicines found.
                    </td>
                  </tr>
                )}
                {items.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 font-mono text-xs text-slate-700">
                      {item.sku}
                    </td>
                    <td className="px-5 py-3">
                      <p className="font-medium text-slate-900">{item.name}</p>
                      {(item.generic_name || item.manufacturer) && (
                        <p className="text-xs text-slate-500">
                          {[item.generic_name, item.manufacturer]
                            .filter(Boolean)
                            .join(" • ")}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-3 whitespace-nowrap">
                      <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700">
                        {item.unit}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right font-medium text-slate-900">
                      {formatCurrency(item.sale_price)}
                    </td>
                    <td className="px-5 py-3 text-right text-slate-600">
                      {Number(item.tax_percent).toFixed(2)}%
                    </td>
                    <td className="px-5 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <span className="font-semibold text-slate-900">
                          {item.total_stock}
                        </span>
                        {item.is_low_stock && (
                          <Badge variant="warning">Low</Badge>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-3 text-slate-600">
                      {formatDate(item.earliest_expiry)}
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap space-x-1.5">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openBatches(item.id)}
                        disabled={detailLoading}
                      >
                        Batches
                      </Button>
                      {isAdmin && (
                        <>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => openEditItemModal(item)}
                            title="Edit medicine"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="destructive"
                            size="sm"
                            onClick={() => setDeletingItem(item)}
                            title="Delete medicine"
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
      )}

      {/* Alerts Tab */}
      {tab === "alerts" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-amber-700">
                <AlertTriangle className="h-4 w-4" />
                Low Stock Items ({alerts?.low_stock_items.length ?? 0})
              </CardTitle>
              {(alerts?.low_stock_items.length ?? 0) > 0 && (
                <div className="flex items-center gap-2">
                  <a href="/api/proxy/requisitions/template?from_low_stock=true">
                    <Button variant="outline" size="sm">
                      <Download className="h-3.5 w-3.5" />
                      PR .xlsx
                    </Button>
                  </a>
                  <Button
                    size="sm"
                    onClick={handleCreateLowStockPR}
                    disabled={creatingPr}
                  >
                    <ClipboardPlus className="h-3.5 w-3.5" />
                    {creatingPr ? "Creating..." : "Create PR"}
                  </Button>
                </div>
              )}
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                    <th className="px-4 py-2.5">Medicine</th>
                    <th className="px-4 py-2.5 text-right">Stock</th>
                    <th className="px-4 py-2.5 text-right">Reorder At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {alerts?.low_stock_items.length === 0 && (
                    <tr>
                      <td
                        colSpan={3}
                        className="px-4 py-6 text-center text-slate-500"
                      >
                        All items are above reorder levels.
                      </td>
                    </tr>
                  )}
                  {alerts?.low_stock_items.map((row) => (
                    <tr key={row.item_id}>
                      <td className="px-4 py-2.5">
                        <p className="font-medium text-slate-900">{row.name}</p>
                        <p className="font-mono text-xs text-slate-500">
                          {row.sku}
                        </p>
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold text-amber-700">
                        {row.total_stock} {row.unit}
                      </td>
                      <td className="px-4 py-2.5 text-right text-slate-600">
                        {row.reorder_level}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-red-700">
                <Clock className="h-4 w-4" />
                Expiring Soon & Expired Batches
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                    <th className="px-4 py-2.5">Medicine / Batch</th>
                    <th className="px-4 py-2.5">Expiry</th>
                    <th className="px-4 py-2.5 text-right">Qty</th>
                    <th className="px-4 py-2.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {alerts &&
                    alerts.expired_batches.length === 0 &&
                    alerts.expiring_soon_batches.length === 0 && (
                      <tr>
                        <td
                          colSpan={4}
                          className="px-4 py-6 text-center text-slate-500"
                        >
                          No expired or expiring batches within 30 days.
                        </td>
                      </tr>
                    )}
                  {alerts?.expired_batches.map((b) => (
                    <tr key={`exp-${b.batch_id}`} className="bg-red-50/40">
                      <td className="px-4 py-2.5">
                        <p className="font-medium text-slate-900">
                          {b.item_name}
                        </p>
                        <p className="text-xs text-slate-500">
                          Batch {b.batch_number}
                        </p>
                      </td>
                      <td className="px-4 py-2.5 text-red-700 font-medium">
                        {formatDate(b.expiry_date)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold">
                        {b.quantity}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <Badge variant="destructive">Expired</Badge>
                      </td>
                    </tr>
                  ))}
                  {alerts?.expiring_soon_batches.map((b) => (
                    <tr key={`soon-${b.batch_id}`}>
                      <td className="px-4 py-2.5">
                        <p className="font-medium text-slate-900">
                          {b.item_name}
                        </p>
                        <p className="text-xs text-slate-500">
                          Batch {b.batch_number}
                        </p>
                      </td>
                      <td className="px-4 py-2.5 text-amber-700 font-medium">
                        {formatDate(b.expiry_date)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold">
                        {b.quantity}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <Badge variant="warning">Expiring</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Admin Excel Import & Logs Tab */}
      {tab === "imports" && isAdmin && (
        <div className="space-y-6">
          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>1. Item Master (.xlsx)</CardTitle>
                <a
                  href="/api/proxy/items/template"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 hover:underline"
                >
                  <Download className="h-3.5 w-3.5" />
                  Template
                </a>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-xs text-slate-500">
                  Bulk insert or update medicines by SKU (`sku`, `name`, `unit`
                  / UOM, `mrp`, `sale_price`, `tax_percent`, `reorder_level`).
                </p>
                <Input
                  type="file"
                  accept=".xlsx"
                  onChange={(e) => setItemFile(e.target.files?.[0] ?? null)}
                />
                <Button
                  onClick={() => handleUpload("items")}
                  disabled={!itemFile || uploadingType !== null}
                  className="w-full"
                >
                  <Upload className="h-4 w-4" />
                  {uploadingType === "items"
                    ? "Uploading Item Master..."
                    : "Upload Item Master"}
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>2. Stock Batch Update (.xlsx)</CardTitle>
                <a
                  href="/api/proxy/stock/template"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 hover:underline"
                >
                  <Download className="h-3.5 w-3.5" />
                  Template
                </a>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-xs text-slate-500">
                  Add or adjust batches (`sku`, `batch_number`, `expiry_date`,
                  `quantity_delta`, `purchase_price`). Expired batches are
                  rejected.
                </p>
                <Input
                  type="file"
                  accept=".xlsx"
                  onChange={(e) => setStockFile(e.target.files?.[0] ?? null)}
                />
                <Button
                  onClick={() => handleUpload("stock")}
                  disabled={!stockFile || uploadingType !== null}
                  className="w-full"
                >
                  <Upload className="h-4 w-4" />
                  {uploadingType === "stock"
                    ? "Uploading Stock Batches..."
                    : "Upload Stock Batches"}
                </Button>
              </CardContent>
            </Card>
          </div>

          {importSummary && (
            <Card className="border-emerald-200">
              <CardHeader>
                <CardTitle className="text-emerald-800">
                  Import Result: {importSummary.filename}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap gap-3 text-sm">
                  <Badge variant="secondary">
                    Total Rows: {importSummary.total_rows}
                  </Badge>
                  <Badge variant="default">
                    Inserted: {importSummary.inserted}
                  </Badge>
                  <Badge variant="default">
                    Updated: {importSummary.updated}
                  </Badge>
                  <Badge
                    variant={
                      importSummary.failed_rows > 0
                        ? "destructive"
                        : "secondary"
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

          <Card>
            <CardHeader>
              <CardTitle>Recent Import Audit Logs</CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                    <th className="px-5 py-3">Date</th>
                    <th className="px-5 py-3">Type</th>
                    <th className="px-5 py-3">File</th>
                    <th className="px-5 py-3">Uploaded By</th>
                    <th className="px-5 py-3 text-right">Success / Failed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {logs.length === 0 && (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-5 py-6 text-center text-slate-500"
                      >
                        No Excel imports recorded yet.
                      </td>
                    </tr>
                  )}
                  {logs.map((log) => (
                    <tr key={log.id}>
                      <td className="px-5 py-3 text-slate-600">
                        {formatDateTime(log.created_at)}
                      </td>
                      <td className="px-5 py-3">
                        <Badge variant="secondary">{log.import_type}</Badge>
                      </td>
                      <td className="px-5 py-3 font-medium text-slate-900">
                        {log.filename}
                      </td>
                      <td className="px-5 py-3 text-slate-600">
                        {log.uploaded_by_name}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <span className="font-semibold text-emerald-700">
                          {log.success_rows}
                        </span>
                        {" / "}
                        <span
                          className={
                            log.failed_rows > 0
                              ? "font-semibold text-red-600"
                              : "text-slate-500"
                          }
                        >
                          {log.failed_rows}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      )}

      {/* FEFO Batch Modal */}
      <Modal
        open={selectedItem !== null}
        onClose={() => {
          setSelectedItem(null);
          setAdjustTarget(null);
        }}
        title={selectedItem ? `${selectedItem.name} (${selectedItem.sku})` : ""}
        subtitle={
          selectedItem
            ? `Active Non-Expired Stock: ${selectedItem.total_stock} ${selectedItem.unit} • Sale Price ${formatCurrency(selectedItem.sale_price)}`
            : undefined
        }
        maxWidthClass="max-w-3xl"
      >
        {selectedItem && (
          <div className="space-y-4">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                    <th className="px-3 py-2">Store</th>
                    <th className="px-3 py-2">Batch #</th>
                    <th className="px-3 py-2">Expiry Date (FEFO)</th>
                    <th className="px-3 py-2 text-right">Qty</th>
                    <th className="px-3 py-2 text-right">Purchase Price</th>
                    <th className="px-3 py-2 text-right">Status</th>
                    {isAdmin && <th className="px-3 py-2 text-right">Admin</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedItem.batches.length === 0 && (
                    <tr>
                      <td
                        colSpan={isAdmin ? 7 : 6}
                        className="px-3 py-6 text-center text-slate-500"
                      >
                        No batches recorded for this item yet.
                      </td>
                    </tr>
                  )}
                  {selectedItem.batches.map((b) => {
                    const expired = b.expiry_date <= todayIso;
                    return (
                      <tr key={b.id}>
                        <td className="px-3 py-2 text-xs font-medium text-slate-700">
                          {b.store_code === "WAREHOUSE"
                            ? "Indent"
                            : b.store_name || "Pharmacy Store"}
                        </td>
                        <td className="px-3 py-2 font-mono text-xs">
                          {b.batch_number}
                        </td>
                        <td className="px-3 py-2">{formatDate(b.expiry_date)}</td>
                        <td className="px-3 py-2 text-right font-semibold">
                          {b.quantity} {selectedItem.unit}
                        </td>
                        <td className="px-3 py-2 text-right">
                          {formatCurrency(b.purchase_price)}
                        </td>
                        <td className="px-3 py-2 text-right">
                          {expired ? (
                            <Badge variant="destructive">Expired</Badge>
                          ) : b.quantity === 0 ? (
                            <Badge variant="secondary">Empty</Badge>
                          ) : (
                            <Badge variant="default">Sellable</Badge>
                          )}
                        </td>
                        {isAdmin && (
                          <td className="px-3 py-2 text-right space-x-1.5 whitespace-nowrap">
                            {expired && b.quantity > 0 ? (
                              <Button
                                size="sm"
                                variant="destructive"
                                onClick={() =>
                                  startAdjust(b, "expired_disposal")
                                }
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Dispose
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => startAdjust(b, "adjustment")}
                              >
                                <SlidersHorizontal className="h-3.5 w-3.5" />
                                Adjust
                              </Button>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {adjustTarget && isAdmin && (
              <form
                onSubmit={handleAdjustSubmit}
                className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-slate-900">
                    {adjustTarget.mode === "expired_disposal"
                      ? `Dispose Expired Batch ${adjustTarget.batch.batch_number}`
                      : `Adjust Batch ${adjustTarget.batch.batch_number}`}
                  </p>
                  <span className="text-xs text-slate-500">
                    Current Qty: {adjustTarget.batch.quantity}
                  </span>
                </div>

                {adjustError && (
                  <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {adjustError}
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-600">
                      {adjustTarget.mode === "expired_disposal"
                        ? "Qty to Dispose"
                        : "Delta (+ add / - deduct)"}
                    </label>
                    <Input
                      type="number"
                      value={adjustDelta}
                      onChange={(e) => setAdjustDelta(e.target.value)}
                      placeholder={
                        adjustTarget.mode === "expired_disposal"
                          ? String(adjustTarget.batch.quantity)
                          : "e.g. -2 or 5"
                      }
                      required
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-xs font-medium text-slate-600">
                      Reason / Audit Note
                    </label>
                    <Input
                      value={adjustNotes}
                      onChange={(e) => setAdjustNotes(e.target.value)}
                      placeholder="e.g. Damaged strip / Physical count mismatch"
                      maxLength={255}
                      required
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setAdjustTarget(null)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    variant={
                      adjustTarget.mode === "expired_disposal"
                        ? "destructive"
                        : "default"
                    }
                    disabled={adjustSaving}
                  >
                    {adjustSaving ? "Saving..." : "Record Stock Event"}
                  </Button>
                </div>
              </form>
            )}
          </div>
        )}
      </Modal>

      {/* Add / Edit Medicine Modal (Admin) */}
      <Modal
        open={itemModalOpen}
        onClose={() => setItemModalOpen(false)}
        title={editingItem ? `Edit Medicine: ${editingItem.name}` : "Add New Medicine"}
        subtitle="Create or update an Item Master medicine without uploading Excel"
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveItem} className="space-y-4">
          {itemFormError && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {itemFormError}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">SKU *</label>
              <Input
                value={itemForm.sku}
                onChange={(e) => setItemForm((p) => ({ ...p, sku: e.target.value }))}
                placeholder="e.g. MED-1001"
                required
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">Medicine Name *</label>
              <Input
                value={itemForm.name}
                onChange={(e) => setItemForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="e.g. Paracetamol 650mg"
                required
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">Generic Name</label>
              <Input
                value={itemForm.generic_name}
                onChange={(e) =>
                  setItemForm((p) => ({ ...p, generic_name: e.target.value }))
                }
                placeholder="e.g. Paracetamol"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">Category</label>
              <Input
                value={itemForm.category}
                onChange={(e) => setItemForm((p) => ({ ...p, category: e.target.value }))}
                placeholder="e.g. Tablet, Syrup"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">Manufacturer</label>
              <Input
                value={itemForm.manufacturer}
                onChange={(e) =>
                  setItemForm((p) => ({ ...p, manufacturer: e.target.value }))
                }
                placeholder="e.g. Micro Labs"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">
                UOM (Unit of Measure) *
              </label>
              {!customUomMode ? (
                <select
                  className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                  value={itemForm.unit}
                  onChange={(e) => {
                    if (e.target.value === "__custom__") {
                      setCustomUomMode(true);
                      setItemForm((p) => ({ ...p, unit: "" }));
                    } else {
                      setItemForm((p) => ({ ...p, unit: e.target.value }));
                    }
                  }}
                  required
                >
                  {STANDARD_UOM_OPTIONS.map((uom) => (
                    <option key={uom} value={uom}>
                      {uom}
                    </option>
                  ))}
                  <option value="__custom__">Other (Custom UOM)...</option>
                </select>
              ) : (
                <div className="flex items-center gap-2">
                  <Input
                    value={itemForm.unit}
                    onChange={(e) => setItemForm((p) => ({ ...p, unit: e.target.value }))}
                    placeholder="Enter custom UOM (e.g. Kit, Pack)"
                    required
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setCustomUomMode(false);
                      setItemForm((p) => ({
                        ...p,
                        unit: STANDARD_UOM_OPTIONS.includes(p.unit) ? p.unit : "Strip",
                      }));
                    }}
                  >
                    List
                  </Button>
                </div>
              )}
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">MRP (₹) *</label>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                value={itemForm.mrp}
                onChange={(e) => setItemForm((p) => ({ ...p, mrp: e.target.value }))}
                required
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">Sale Price (₹) *</label>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                value={itemForm.sale_price}
                onChange={(e) =>
                  setItemForm((p) => ({ ...p, sale_price: e.target.value }))
                }
                required
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">Tax %</label>
              <Input
                type="number"
                step="0.01"
                min="0"
                max="100"
                value={itemForm.tax_percent}
                onChange={(e) =>
                  setItemForm((p) => ({ ...p, tax_percent: e.target.value }))
                }
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">Reorder Level</label>
              <Input
                type="number"
                min="0"
                value={itemForm.reorder_level}
                onChange={(e) =>
                  setItemForm((p) => ({ ...p, reorder_level: e.target.value }))
                }
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setItemModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={savingItem}>
              {savingItem
                ? "Saving..."
                : editingItem
                  ? "Update Medicine"
                  : "Create Medicine"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Medicine Confirmation Modal */}
      <Modal
        open={deletingItem !== null}
        onClose={() => setDeletingItem(null)}
        title="Delete Medicine"
        subtitle={
          deletingItem
            ? `${deletingItem.name} (${deletingItem.sku})`
            : undefined
        }
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Are you sure you want to delete this medicine? Medicines that already
            have active stock, sales, or procurement records cannot be deleted.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeletingItem(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeleteItem}
              disabled={deletingLoading}
            >
              {deletingLoading ? "Deleting..." : "Delete Medicine"}
            </Button>
          </div>
        </div>
      </Modal>
    </AppShell>
  );
}
