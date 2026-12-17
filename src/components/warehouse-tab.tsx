"use client";

import * as React from "react";
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  FileText,
  Package,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
  Truck,
  Warehouse,
  XCircle,
} from "lucide-react";
import {
  apiFetch,
  formatCurrency,
  formatDate,
  formatDateTime,
} from "@/lib/client-api";
import type {
  ItemSummary,
  StockTransfer,
  StoreInfo,
  TransferStatus,
  User,
  WarehouseBatch,
} from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";

function statusTextClasses(status: TransferStatus) {
  if (status === "requested") return "text-amber-700 bg-amber-50 border-amber-200";
  if (status === "in_transit") return "text-blue-700 bg-blue-50 border-blue-200";
  if (status === "arrived") return "text-emerald-700 bg-emerald-50 border-emerald-200";
  return "text-slate-600 bg-slate-100 border-slate-200";
}

function statusLabel(status: TransferStatus) {
  if (status === "requested") return "Requested";
  if (status === "in_transit") return "In Transit";
  if (status === "arrived") return "Arrived";
  return "Cancelled";
}

export function WarehouseTab({
  user,
  onChanged,
}: {
  user: User;
  onChanged?: () => void;
}) {
  const isAdmin = user.role === "admin";
  const isPharmacist = user.role === "pharmacist";
  const [stores, setStores] = React.useState<StoreInfo[]>([]);
  const [transfers, setTransfers] = React.useState<StockTransfer[]>([]);
  const [warehouseBatches, setWarehouseBatches] = React.useState<WarehouseBatch[]>([]);
  const [warehouseItems, setWarehouseItems] = React.useState<ItemSummary[]>([]);
  const [catalogItems, setCatalogItems] = React.useState<ItemSummary[]>([]);

  const [statusFilter, setStatusFilter] = React.useState<TransferStatus | "all">("all");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [batchSearch, setBatchSearch] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  // Add Stock to Warehouse Modal (Admin)
  const [addStockOpen, setAddStockOpen] = React.useState(false);
  const [stockItemId, setStockItemId] = React.useState("");
  const [stockBatchNo, setStockBatchNo] = React.useState("");
  const [stockExpiry, setStockExpiry] = React.useState("");
  const [stockQty, setStockQty] = React.useState("50");
  const [stockPrice, setStockPrice] = React.useState("0");
  const [stockNotes, setStockNotes] = React.useState("");
  const [stockError, setStockError] = React.useState<string | null>(null);
  const [stockSaving, setStockSaving] = React.useState(false);

  // Create Transfer Modal (Request or Direct Send)
  const [transferOpen, setTransferOpen] = React.useState(false);
  const [transferMode, setTransferMode] = React.useState<"request" | "direct_send">("request");
  const [transferNotes, setTransferNotes] = React.useState("");
  const [transferItemSearch, setTransferItemSearch] = React.useState("");
  const [transferLines, setTransferLines] = React.useState<
    Array<{ item_id: string; quantity: string; notes: string }>
  >([]);
  const [transferError, setTransferError] = React.useState<string | null>(null);
  const [transferSaving, setTransferSaving] = React.useState(false);

  // View / Action Transfer Modal
  const [viewing, setViewing] = React.useState<StockTransfer | null>(null);
  const [dispatchQtys, setDispatchQtys] = React.useState<Record<number, string>>({});
  const [dispatchBatchMode, setDispatchBatchMode] = React.useState<
    Record<number, "fefo" | "manual">
  >({});
  const [dispatchBatchPicks, setDispatchBatchPicks] = React.useState<
    Record<number, Record<number, string>>
  >({});
  const [receiveQtys, setReceiveQtys] = React.useState<Record<number, string>>({});
  const [actionNotes, setActionNotes] = React.useState("");
  const [actionBusy, setActionBusy] = React.useState(false);
  const [actionError, setActionError] = React.useState<string | null>(null);

  const todayIso = new Date().toLocaleDateString("en-CA");

  const loadData = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [storesData, transfersData, batchesData, whItemsData, allItemsData] =
        await Promise.all([
          apiFetch<StoreInfo[]>("/stores"),
          apiFetch<StockTransfer[]>("/transfers"),
          apiFetch<WarehouseBatch[]>("/stores/warehouse/batches"),
          apiFetch<ItemSummary[]>("/items?store_code=WAREHOUSE"),
          apiFetch<ItemSummary[]>("/items"),
        ]);
      setStores(storesData);
      setTransfers(transfersData);
      setWarehouseBatches(batchesData);
      setWarehouseItems(whItemsData);
      setCatalogItems(allItemsData);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load warehouse data"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadData();
  }, [loadData]);

  const warehouseStore = stores.find((s) => s.code === "WAREHOUSE");
  const pharmacyStore = stores.find((s) => s.code === "PHARMACY");

  const filteredCatalogForTransfer = React.useMemo(() => {
    const q = transferItemSearch.trim().toLowerCase();
    if (!q) return catalogItems;
    return catalogItems.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        (item.generic_name ?? "").toLowerCase().includes(q)
    );
  }, [catalogItems, transferItemSearch]);

  const whStockByItemId = React.useMemo(() => {
    const map: Record<number, number> = {};
    for (const item of warehouseItems) {
      map[item.id] = item.total_stock;
    }
    return map;
  }, [warehouseItems]);

  const validWarehouseBatchesByItem = React.useMemo(() => {
    const map: Record<number, WarehouseBatch[]> = {};
    for (const b of warehouseBatches) {
      if (b.quantity > 0 && b.expiry_date > todayIso) {
        if (!map[b.item_id]) map[b.item_id] = [];
        map[b.item_id].push(b);
      }
    }
    return map;
  }, [warehouseBatches, todayIso]);

  const statusCounts = React.useMemo(() => {
    const counts = { all: transfers.length, requested: 0, in_transit: 0, arrived: 0, cancelled: 0 };
    for (const t of transfers) {
      counts[t.status] += 1;
    }
    return counts;
  }, [transfers]);

  const filteredTransfers = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transfers.filter((t) => {
      if (statusFilter !== "all" && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.transfer_number.toLowerCase().includes(q) ||
        (t.notes ?? "").toLowerCase().includes(q) ||
        t.items.some(
          (line) =>
            line.item_name.toLowerCase().includes(q) ||
            line.sku.toLowerCase().includes(q)
        )
      );
    });
  }, [transfers, statusFilter, searchQuery]);

  const filteredBatches = React.useMemo(() => {
    const q = batchSearch.trim().toLowerCase();
    if (!q) return warehouseBatches;
    return warehouseBatches.filter(
      (b) =>
        b.item_name.toLowerCase().includes(q) ||
        b.sku.toLowerCase().includes(q) ||
        b.batch_number.toLowerCase().includes(q)
    );
  }, [warehouseBatches, batchSearch]);

  function openAddStockModal() {
    setStockItemId(catalogItems[0] ? String(catalogItems[0].id) : "");
    setStockBatchNo("");
    setStockExpiry("");
    setStockQty("50");
    setStockPrice("0");
    setStockNotes("");
    setStockError(null);
    setAddStockOpen(true);
  }

  async function handleAddWarehouseStock(e: React.FormEvent) {
    e.preventDefault();
    setStockError(null);
    const qty = Number(stockQty);
    const price = Number(stockPrice || 0);
    if (!stockItemId || !stockBatchNo.trim() || !stockExpiry || !Number.isInteger(qty) || qty <= 0) {
      setStockError("Select a medicine, enter a batch #, future expiry date, and positive quantity.");
      return;
    }
    setStockSaving(true);
    try {
      await apiFetch("/stores/warehouse/stock", {
        method: "POST",
        body: JSON.stringify({
          item_id: Number(stockItemId),
          batch_number: stockBatchNo.trim(),
          expiry_date: stockExpiry,
          quantity: qty,
          purchase_price: price,
          notes: stockNotes.trim() || null,
        }),
      });
      setAddStockOpen(false);
      await loadData();
      onChanged?.();
    } catch (err) {
      setStockError(err instanceof Error ? err.message : "Failed to add stock to Indent");
    } finally {
      setStockSaving(false);
    }
  }

  function openTransferModal(mode: "request" | "direct_send") {
    setTransferMode(mode);
    setTransferNotes("");
    setTransferItemSearch("");
    setTransferLines([
      {
        item_id: "",
        quantity: "10",
        notes: "",
      },
    ]);
    setTransferError(null);
    setTransferOpen(true);
  }

  function addSearchedMedicineToTransfer(item: ItemSummary) {
    const itemIdStr = String(item.id);
    setTransferLines((prev) => {
      if (prev.some((l) => l.item_id === itemIdStr)) {
        return prev;
      }
      const emptyIdx = prev.findIndex((l) => !l.item_id);
      if (emptyIdx !== -1) {
        return prev.map((l, idx) =>
          idx === emptyIdx ? { ...l, item_id: itemIdStr } : l
        );
      }
      return [...prev, { item_id: itemIdStr, quantity: "10", notes: "" }];
    });
    setTransferItemSearch("");
  }

  async function handleCreateTransfer(e: React.FormEvent) {
    e.preventDefault();
    setTransferError(null);
    const parsedLines = transferLines.map((l) => ({
      item_id: Number(l.item_id),
      quantity: Number(l.quantity),
      notes: l.notes.trim() || null,
    }));
    if (
      parsedLines.some(
        (l) => !l.item_id || !Number.isInteger(l.quantity) || l.quantity <= 0
      )
    ) {
      setTransferError("Every line must have a medicine and a positive quantity.");
      return;
    }
    setTransferSaving(true);
    try {
      await apiFetch("/transfers", {
        method: "POST",
        body: JSON.stringify({
          mode: transferMode,
          notes: transferNotes.trim() || null,
          items: parsedLines,
        }),
      });
      setTransferOpen(false);
      await loadData();
      onChanged?.();
    } catch (err) {
      setTransferError(err instanceof Error ? err.message : "Failed to create transfer");
    } finally {
      setTransferSaving(false);
    }
  }

  function openViewTransfer(t: StockTransfer) {
    setViewing(t);
    setActionNotes("");
    setActionError(null);
    const initialDisp: Record<number, string> = {};
    const initialMode: Record<number, "fefo" | "manual"> = {};
    const initialPicks: Record<number, Record<number, string>> = {};
    const initialRecv: Record<number, string> = {};
    for (const line of t.items) {
      const available = whStockByItemId[line.item_id] ?? 0;
      initialDisp[line.item_id] = String(
        available > 0 ? Math.min(line.requested_qty, available) : 0
      );
      initialMode[line.item_id] = "fefo";
      initialPicks[line.item_id] = {};
      initialRecv[line.id] = String(line.dispatched_qty);
    }
    setDispatchQtys(initialDisp);
    setDispatchBatchMode(initialMode);
    setDispatchBatchPicks(initialPicks);
    setReceiveQtys(initialRecv);
  }

  async function handleDispatch() {
    if (!viewing) return;
    setActionError(null);

    const itemsPayload: Array<{
      item_id: number;
      quantity: number;
      batches?: Array<{ batch_id: number; quantity: number }>;
      notes?: string | null;
    }> = [];

    for (const line of viewing.items) {
      const mode = dispatchBatchMode[line.item_id] ?? "fefo";
      const availBatches = validWarehouseBatchesByItem[line.item_id] ?? [];

      if (mode === "manual") {
        const picksMap = dispatchBatchPicks[line.item_id] ?? {};
        const batches: Array<{ batch_id: number; quantity: number }> = [];
        let manualTotal = 0;

        for (const b of availBatches) {
          const raw = picksMap[b.id];
          if (!raw || raw.trim() === "") continue;
          const qty = Number(raw);
          if (!Number.isInteger(qty) || qty < 0) {
            setActionError(
              `Batch '${b.batch_number}' quantity for '${line.item_name}' must be a whole number.`
            );
            return;
          }
          if (qty > b.quantity) {
            setActionError(
              `Batch '${b.batch_number}' for '${line.item_name}' only has ${b.quantity} available.`
            );
            return;
          }
          if (qty > 0) {
            batches.push({ batch_id: b.id, quantity: qty });
            manualTotal += qty;
          }
        }

        itemsPayload.push({
          item_id: line.item_id,
          quantity: manualTotal,
          batches: manualTotal > 0 ? batches : undefined,
          notes: line.notes ?? null,
        });
      } else {
        const qty = Number(dispatchQtys[line.item_id] ?? 0);
        const avail = whStockByItemId[line.item_id] ?? 0;
        if (!Number.isInteger(qty) || qty < 0) {
          setActionError(`Dispatch quantity for '${line.item_name}' must be 0 or higher.`);
          return;
        }
        if (qty > avail) {
          setActionError(
            `Insufficient Indent stock for '${line.item_name}': requested dispatch ${qty}, available ${avail}.`
          );
          return;
        }
        itemsPayload.push({
          item_id: line.item_id,
          quantity: qty,
          notes: line.notes ?? null,
        });
      }
    }

    const totalDispatch = itemsPayload.reduce((acc, item) => acc + item.quantity, 0);
    if (totalDispatch <= 0) {
      setActionError("Dispatch quantity must be greater than 0 for at least one medicine.");
      return;
    }

    setActionBusy(true);
    try {
      const updated = await apiFetch<StockTransfer>(`/transfers/${viewing.id}/dispatch`, {
        method: "POST",
        body: JSON.stringify({
          notes: actionNotes.trim() || null,
          items: itemsPayload,
        }),
      });
      openViewTransfer(updated);
      await loadData();
      onChanged?.();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to dispatch transfer");
    } finally {
      setActionBusy(false);
    }
  }

  function getConfiguredDispatchQty(itemId: number): number {
    const mode = dispatchBatchMode[itemId] ?? "fefo";
    if (mode === "manual") {
      const availBatches = validWarehouseBatchesByItem[itemId] ?? [];
      const picksMap = dispatchBatchPicks[itemId] ?? {};
      return availBatches.reduce((sum, b) => {
        const n = Number(picksMap[b.id] ?? 0);
        return sum + (Number.isInteger(n) && n > 0 ? n : 0);
      }, 0);
    }
    const rawQty = Number(dispatchQtys[itemId] ?? 0);
    return Number.isFinite(rawQty) && rawQty > 0 ? rawQty : 0;
  }

  function getPreviewExpiryDates(itemId: number, qty: number): string[] {
    const availBatches = validWarehouseBatchesByItem[itemId] ?? [];
    if (availBatches.length === 0 || qty <= 0) return [];
    const mode = dispatchBatchMode[itemId] ?? "fefo";
    const dates: string[] = [];

    if (mode === "manual") {
      const picksMap = dispatchBatchPicks[itemId] ?? {};
      for (const b of availBatches) {
        const picked = Number(picksMap[b.id] ?? 0);
        if (Number.isInteger(picked) && picked > 0 && !dates.includes(b.expiry_date)) {
          dates.push(b.expiry_date);
        }
      }
      return dates;
    }

    let remaining = qty;
    for (const b of availBatches) {
      if (remaining <= 0) break;
      if (!dates.includes(b.expiry_date)) {
        dates.push(b.expiry_date);
      }
      remaining -= b.quantity;
    }
    return dates;
  }

  async function handleReceive() {
    if (!viewing) return;
    setActionBusy(true);
    setActionError(null);
    try {
      const itemsPayload = viewing.items.map((line) => ({
        transfer_item_id: line.id,
        received_qty: Number(receiveQtys[line.id] ?? line.dispatched_qty),
      }));
      if (
        itemsPayload.some(
          (l, idx) =>
            !Number.isInteger(l.received_qty) ||
            l.received_qty < 0 ||
            l.received_qty > viewing.items[idx].dispatched_qty
        )
      ) {
        setActionError("Arrived quantity must be between 0 and the dispatched quantity.");
        setActionBusy(false);
        return;
      }
      const updated = await apiFetch<StockTransfer>(`/transfers/${viewing.id}/receive`, {
        method: "POST",
        body: JSON.stringify({
          notes: actionNotes.trim() || null,
          items: itemsPayload,
        }),
      });
      openViewTransfer(updated);
      await loadData();
      onChanged?.();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to mark arrived");
    } finally {
      setActionBusy(false);
    }
  }

  async function handleCancel() {
    if (!viewing) return;
    setActionBusy(true);
    setActionError(null);
    try {
      const updated = await apiFetch<StockTransfer>(`/transfers/${viewing.id}/cancel`, {
        method: "POST",
        body: JSON.stringify({ notes: actionNotes.trim() || null }),
      });
      openViewTransfer(updated);
      await loadData();
      onChanged?.();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to cancel transfer");
    } finally {
      setActionBusy(false);
    }
  }

  const selectedAddItem = catalogItems.find((i) => String(i.id) === stockItemId);

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500">
          Connected stores: <strong>Indent</strong> (bulk storage) →{" "}
          <strong>Pharmacy Store</strong> (POS counter)
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <Button size="sm" variant="outline" onClick={openAddStockModal}>
              <Plus className="h-4 w-4" />
              Add Medicine to Indent
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={() => openTransferModal("request")}>
            <Package className="h-4 w-4" />
            Create Indent
          </Button>
          {isAdmin && (
            <Button size="sm" onClick={() => openTransferModal("direct_send")}>
              <Send className="h-4 w-4" />
              Send to Pharmacy
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={loadData} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between text-sm text-slate-500">
              <span>Indent Stock</span>
              <Warehouse className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {warehouseStore ? warehouseStore.total_units.toLocaleString("en-IN") : "—"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {warehouseStore
                ? `${warehouseStore.sku_count} medicine(s) • ${warehouseStore.batch_count} batch(es)`
                : "Loading..."}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between text-sm text-slate-500">
              <span>Pharmacy Store Stock</span>
              <Package className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {pharmacyStore ? pharmacyStore.total_units.toLocaleString("en-IN") : "—"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {pharmacyStore
                ? `${pharmacyStore.sku_count} medicine(s) sellable at POS`
                : "Loading..."}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between text-sm text-slate-500">
              <span>Requested</span>
              <Package className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-amber-700">
              {statusCounts.requested}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Waiting for Indent dispatch
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between text-sm text-slate-500">
              <span>In Transit</span>
              <Truck className="h-4 w-4 text-blue-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-blue-700">
              {statusCounts.in_transit}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Sent • awaiting Pharmacy arrival
            </p>
          </CardContent>
        </Card>
      </section>

      {/* Transfers Pipeline Card */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setStatusFilter("all")}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                statusFilter === "all"
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              All ({statusCounts.all})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter("requested")}
              className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                statusFilter === "requested"
                  ? "border-amber-500 bg-amber-100 text-amber-900"
                  : "border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100"
              }`}
            >
              Requested ({statusCounts.requested})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter("in_transit")}
              className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                statusFilter === "in_transit"
                  ? "border-blue-500 bg-blue-100 text-blue-900"
                  : "border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100"
              }`}
            >
              In Transit ({statusCounts.in_transit})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter("arrived")}
              className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                statusFilter === "arrived"
                  ? "border-emerald-500 bg-emerald-100 text-emerald-900"
                  : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
              }`}
            >
              Arrived ({statusCounts.arrived})
            </button>
            {statusCounts.cancelled > 0 && (
              <button
                type="button"
                onClick={() => setStatusFilter("cancelled")}
                className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                  statusFilter === "cancelled"
                    ? "border-slate-500 bg-slate-200 text-slate-900"
                    : "border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                Cancelled ({statusCounts.cancelled})
              </button>
            )}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Search indent # or medicine..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>
        </CardHeader>

        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">Indent #</th>
                <th className="px-4 py-3">Route</th>
                <th className="px-4 py-3">Medicines</th>
                <th className="px-4 py-3 text-right">Qty</th>
                <th className="px-4 py-3">Updated</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!loading && filteredTransfers.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-slate-500">
                    No indents match the selected status. Click{" "}
                    <strong>Create Indent</strong> or{" "}
                    <strong>Send to Pharmacy</strong> to create one.
                  </td>
                </tr>
              )}
              {filteredTransfers.map((t) => {
                const uniqueNames = Array.from(new Set(t.items.map((l) => l.item_name)));
                const summaryNames =
                  uniqueNames.length <= 2
                    ? uniqueNames.join(", ")
                    : `${uniqueNames.slice(0, 2).join(", ")} (+${uniqueNames.length - 2} more)`;
                const qtyShown =
                  t.status === "requested"
                    ? t.total_requested_qty
                    : t.status === "in_transit"
                    ? t.total_dispatched_qty
                    : t.total_received_qty || t.total_dispatched_qty || t.total_requested_qty;
                const totalShortage =
                  t.status === "arrived"
                    ? t.items.reduce((acc, l) => acc + (l.shortage_qty || 0), 0)
                    : 0;
                return (
                  <tr
                    key={t.id}
                    onClick={() => openViewTransfer(t)}
                    className="cursor-pointer hover:bg-slate-50"
                  >
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                      {t.transfer_number}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap">
                      {t.from_store_code === "WAREHOUSE" ? "Indent" : t.from_store_name}{" "}
                      <ArrowRight className="inline h-3 w-3 mx-0.5 text-slate-400" />{" "}
                      {t.to_store_name}
                    </td>
                    <td className="px-4 py-3 text-slate-800">
                      <p className="font-medium">{summaryNames}</p>
                      {t.notes && (
                        <p className="text-xs text-slate-500">{t.notes}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900">
                      {qtyShown}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                      {formatDateTime(t.arrived_at || t.dispatched_at || t.requested_at)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusTextClasses(
                            t.status
                          )}`}
                        >
                          {statusLabel(t.status)}
                        </span>
                        {totalShortage > 0 && (
                          <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                            Short: {totalShortage}
                          </span>
                        )}
                      </div>
                    </td>
                    <td
                      className="px-4 py-3 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openViewTransfer(t)}
                        title="View & manage transfer"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Indent Stock Batches */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle>Medicines Stored in Indent ({filteredBatches.length})</CardTitle>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Search medicine, SKU, batch..."
              value={batchSearch}
              onChange={(e) => setBatchSearch(e.target.value)}
              className="pl-9"
            />
          </div>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">SKU</th>
                <th className="px-4 py-3">Medicine</th>
                <th className="px-4 py-3">Batch #</th>
                <th className="px-4 py-3">Expiry</th>
                <th className="px-4 py-3 text-right">Qty in Indent</th>
                <th className="px-4 py-3 text-right">Purchase Cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!loading && filteredBatches.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-slate-500">
                    No batches in Indent yet. Add stock directly or receive via GRN.
                  </td>
                </tr>
              )}
              {filteredBatches.map((b) => {
                const expired = b.expiry_date <= todayIso;
                return (
                  <tr key={b.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">
                      {b.sku}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{b.item_name}</p>
                      {b.generic_name && (
                        <p className="text-xs text-slate-500">{b.generic_name}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{b.batch_number}</td>
                    <td className="px-4 py-3 text-xs">
                      <span className={expired ? "font-semibold text-red-600" : "text-slate-700"}>
                        {formatDate(b.expiry_date)}
                        {expired ? " (Expired)" : ""}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900">
                      {b.quantity} {b.unit}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-700">
                      {formatCurrency(b.purchase_price)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Modal: Add Medicine Stock Directly to Indent (Admin) */}
      <Modal
        open={addStockOpen}
        onClose={() => setAddStockOpen(false)}
        title="Add Medicine Stock to Indent"
        subtitle="Creates or increments a batch in the Indent store and logs a stock_in event"
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleAddWarehouseStock} className="space-y-4">
          {stockError && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {stockError}
            </div>
          )}
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-600">Medicine *</label>
            <select
              className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
              value={stockItemId}
              onChange={(e) => setStockItemId(e.target.value)}
              required
            >
              <option value="">Select medicine...</option>
              {catalogItems.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} ({item.sku}) — {item.unit}
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">Batch Number *</label>
              <Input
                value={stockBatchNo}
                onChange={(e) => setStockBatchNo(e.target.value)}
                placeholder="e.g. WH-2026-01"
                required
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">Expiry Date *</label>
              <Input
                type="date"
                value={stockExpiry}
                onChange={(e) => setStockExpiry(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">
                Quantity {selectedAddItem ? `(${selectedAddItem.unit})` : ""} *
              </label>
              <Input
                type="number"
                min="1"
                value={stockQty}
                onChange={(e) => setStockQty(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">
                Purchase Cost / Unit (₹)
              </label>
              <Input
                type="number"
                step="0.01"
                min="0"
                value={stockPrice}
                onChange={(e) => setStockPrice(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-600">Notes</label>
            <Input
              value={stockNotes}
              onChange={(e) => setStockNotes(e.target.value)}
              placeholder="Optional storage / rack note"
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setAddStockOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={stockSaving}>
              {stockSaving ? "Saving..." : "Save to Indent"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Create Indent / Send Directly to Pharmacy */}
      <Modal
        open={transferOpen}
        onClose={() => setTransferOpen(false)}
        title={
          transferMode === "direct_send"
            ? "Send Stock from Indent → Pharmacy"
            : "Create Indent"
        }
        subtitle={
          transferMode === "direct_send"
            ? "Deducts FEFO batches from Indent immediately and marks shipment In Transit"
            : "Creates a Requested indent for Indent staff to pack and send"
        }
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleCreateTransfer} className="space-y-4">
          {transferError && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {transferError}
            </div>
          )}

          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-600">Indent Notes</label>
            <Input
              value={transferNotes}
              onChange={(e) => setTransferNotes(e.target.value)}
              placeholder="e.g. Morning counter refill"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase text-slate-500">
                Medicines
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setTransferLines((prev) => [
                    ...prev,
                    {
                      item_id: "",
                      quantity: "10",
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
                  value={transferItemSearch}
                  onChange={(e) => setTransferItemSearch(e.target.value)}
                  placeholder="Search medicine by name, SKU, or generic..."
                  className="pl-9 pr-16"
                />
                {transferItemSearch && (
                  <button
                    type="button"
                    onClick={() => setTransferItemSearch("")}
                    className="absolute right-2.5 top-2 text-xs font-medium text-slate-500 hover:text-slate-800"
                  >
                    Clear
                  </button>
                )}
              </div>

              {transferItemSearch.trim() !== "" && (
                <div className="max-h-44 overflow-y-auto rounded-md border border-slate-200 bg-slate-50 divide-y divide-slate-200">
                  {filteredCatalogForTransfer.length === 0 ? (
                    <p className="px-3 py-2 text-xs text-slate-500">
                      No medicines match &ldquo;{transferItemSearch.trim()}&rdquo;.
                    </p>
                  ) : (
                    filteredCatalogForTransfer.slice(0, 12).map((item) => {
                      const alreadyAdded = transferLines.some(
                        (l) => l.item_id === String(item.id)
                      );
                      const stockCount = whStockByItemId[item.id] ?? 0;
                      const blockedForDirectSend =
                        transferMode === "direct_send" && stockCount <= 0;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          disabled={blockedForDirectSend}
                          onClick={() => addSearchedMedicineToTransfer(item)}
                          className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-white disabled:opacity-45 disabled:cursor-not-allowed"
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
                                stockCount > 0
                                  ? "font-semibold text-emerald-700"
                                  : "text-slate-400"
                              }
                            >
                              Indent: {stockCount}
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

            {transferLines.map((line, idx) => {
              const selected = catalogItems.find((i) => String(i.id) === line.item_id);
              const whQty = selected ? whStockByItemId[selected.id] ?? 0 : 0;
              const dropdownItems =
                selected &&
                !filteredCatalogForTransfer.some((item) => item.id === selected.id)
                  ? [selected, ...filteredCatalogForTransfer]
                  : filteredCatalogForTransfer;
              return (
                <div key={idx} className="grid gap-2 sm:grid-cols-12 items-center">
                  <select
                    className="sm:col-span-6 h-10 rounded-md border border-slate-300 bg-white px-3 text-sm"
                    value={line.item_id}
                    onChange={(e) =>
                      setTransferLines((prev) =>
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
                        {item.name} ({item.sku}) • Indent: {whStockByItemId[item.id] ?? 0}{" "}
                        {item.unit}
                      </option>
                    ))}
                  </select>
                  <div className="sm:col-span-3 flex items-center gap-1.5">
                    <Input
                      type="number"
                      min="1"
                      max={transferMode === "direct_send" && whQty > 0 ? whQty : undefined}
                      value={line.quantity}
                      onChange={(e) =>
                        setTransferLines((prev) =>
                          prev.map((l, i) =>
                            i === idx ? { ...l, quantity: e.target.value } : l
                          )
                        )
                      }
                      required
                    />
                    <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
                      {selected?.unit ?? "Unit"}
                    </span>
                  </div>
                  <Input
                    className="sm:col-span-2"
                    value={line.notes}
                    onChange={(e) =>
                      setTransferLines((prev) =>
                        prev.map((l, i) =>
                          i === idx ? { ...l, notes: e.target.value } : l
                        )
                      )
                    }
                    placeholder="Note"
                  />
                  {transferLines.length > 1 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="sm:col-span-1"
                      onClick={() =>
                        setTransferLines((prev) => prev.filter((_, i) => i !== idx))
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5 text-red-600" />
                    </Button>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setTransferOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={transferSaving}>
              {transferSaving
                ? "Submitting..."
                : transferMode === "direct_send"
                ? "Dispatch (In Transit)"
                : "Submit Indent"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Transfer Details & Status Progression */}
      <Modal
        open={viewing !== null}
        onClose={() => setViewing(null)}
        title={viewing ? `${viewing.transfer_number}` : ""}
        subtitle={
          viewing
            ? `${
                viewing.from_store_code === "WAREHOUSE"
                  ? "Indent"
                  : viewing.from_store_name
              } → ${viewing.to_store_name} • Requested by ${viewing.requested_by_name}`
            : undefined
        }
        maxWidthClass="max-w-4xl"
      >
        {viewing && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-slate-50 px-3 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-semibold ${statusTextClasses(
                    viewing.status
                  )}`}
                >
                  {statusLabel(viewing.status)}
                </span>
                <span className="text-slate-600">
                  Requested: {formatDateTime(viewing.requested_at)}
                </span>
                {viewing.dispatched_at && (
                  <span className="text-blue-700">
                    In Transit: {formatDateTime(viewing.dispatched_at)}
                    {viewing.dispatched_by_name ? ` (${viewing.dispatched_by_name})` : ""}
                  </span>
                )}
                {viewing.arrived_at && (
                  <span className="text-emerald-700">
                    Arrived: {formatDateTime(viewing.arrived_at)}
                    {viewing.received_by_name ? ` (${viewing.received_by_name})` : ""}
                  </span>
                )}
              </div>

              <a
                href={`/api/proxy/transfers/${viewing.id}/pdf`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline"
              >
                <FileText className="h-3.5 w-3.5" />
                Indent PDF
              </a>
            </div>

            {viewing.notes && (
              <p className="text-xs text-slate-600">
                <strong>Notes:</strong> {viewing.notes}
              </p>
            )}

            {actionError && (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {actionError}
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                    <th className="px-3 py-2">Medicine</th>
                    <th className="px-3 py-2">UOM</th>
                    <th className="px-3 py-2">Batch</th>
                    <th className="px-3 py-2">Expiry</th>
                    <th className="px-3 py-2 text-right">Req</th>
                    <th className="px-3 py-2 text-right">
                      {viewing.status === "requested" && isAdmin ? "Dispatch Qty" : "In Transit"}
                    </th>
                    <th className="px-3 py-2 text-right">Arrived</th>
                    {(viewing.status === "in_transit" || viewing.status === "arrived") && (
                      <th className="px-3 py-2 text-right">Shortage</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {viewing.items.map((line) => {
                    const canConfigureDispatch = viewing.status === "requested" && isAdmin;
                    const availTotal = whStockByItemId[line.item_id] ?? 0;
                    const availBatches = validWarehouseBatchesByItem[line.item_id] ?? [];
                    const mode = dispatchBatchMode[line.item_id] ?? "fefo";
                    const picksMap = dispatchBatchPicks[line.item_id] ?? {};
                    const manualTotal =
                      mode === "manual"
                        ? getConfiguredDispatchQty(line.item_id)
                        : 0;
                    const configuredDispatchQty = getConfiguredDispatchQty(line.item_id);
                    const overRequestedBy =
                      canConfigureDispatch && configuredDispatchQty > line.requested_qty
                        ? configuredDispatchQty - line.requested_qty
                        : 0;

                    const liveRecv = Number(receiveQtys[line.id] ?? line.dispatched_qty);
                    const liveShortage =
                      viewing.status === "in_transit"
                        ? isPharmacist
                          ? Math.max(
                              0,
                              line.dispatched_qty -
                                (Number.isFinite(liveRecv) && liveRecv >= 0 ? liveRecv : 0)
                            )
                          : 0
                        : line.shortage_qty;

                    return (
                      <React.Fragment key={line.id}>
                        <tr>
                          <td className="px-3 py-2">
                            <p className="font-medium text-slate-900">{line.item_name}</p>
                            <p className="font-mono text-xs text-slate-500">
                              {line.sku}
                              {canConfigureDispatch && (
                                <span
                                  className={
                                    availTotal < line.requested_qty
                                      ? " ml-2 font-sans font-semibold text-amber-700"
                                      : " ml-2 font-sans text-emerald-700"
                                  }
                                >
                                  (Indent avail: {availTotal})
                                </span>
                              )}
                            </p>
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700">
                              {line.unit}
                            </span>
                          </td>
                          <td className="px-3 py-2 font-mono text-xs">
                            {canConfigureDispatch ? (
                              <div className="flex flex-col gap-1">
                                <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 w-fit">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDispatchBatchMode((prev) => ({
                                        ...prev,
                                        [line.item_id]: "fefo",
                                      }))
                                    }
                                    className={`rounded px-2 py-0.5 font-sans text-[11px] font-semibold transition-colors ${
                                      mode === "fefo"
                                        ? "bg-white text-slate-900 shadow-sm"
                                        : "text-slate-600 hover:text-slate-900"
                                    }`}
                                  >
                                    Auto FEFO
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDispatchBatchMode((prev) => ({
                                        ...prev,
                                        [line.item_id]: "manual",
                                      }))
                                    }
                                    disabled={availBatches.length === 0}
                                    className={`rounded px-2 py-0.5 font-sans text-[11px] font-semibold transition-colors disabled:opacity-40 ${
                                      mode === "manual"
                                        ? "bg-white text-slate-900 shadow-sm"
                                        : "text-slate-600 hover:text-slate-900"
                                    }`}
                                  >
                                    Pick Batches
                                  </button>
                                </div>
                              </div>
                            ) : (
                              line.batch_number ||
                              (viewing.status === "requested" ? "Auto FEFO on dispatch" : "Not Sent")
                            )}
                          </td>
                          <td className="px-3 py-2 text-xs">
                            {line.expiry_date ? (
                              formatDate(line.expiry_date)
                            ) : viewing.status === "requested" ? (
                              (() => {
                                const previewQty = canConfigureDispatch
                                  ? configuredDispatchQty
                                  : line.requested_qty;
                                const previewDates = getPreviewExpiryDates(
                                  line.item_id,
                                  previewQty
                                );
                                if (previewDates.length === 0) return "—";
                                return (
                                  <div>
                                    {previewDates.map((d) => (
                                      <p key={d} className="text-slate-700 whitespace-nowrap">
                                        {formatDate(d)}
                                      </p>
                                    ))}
                                    <p className="text-[10px] text-slate-400">
                                      {mode === "manual" ? "Picked batch" : "FEFO preview"}
                                    </p>
                                  </div>
                                );
                              })()
                            ) : (
                              "—"
                            )}
                          </td>
                          <td className="px-3 py-2 text-right">{line.requested_qty}</td>
                          <td className="px-3 py-2 text-right font-medium text-blue-700">
                            {canConfigureDispatch ? (
                              <div className="flex flex-col items-end gap-1">
                                {mode === "manual" ? (
                                  <span
                                    className={`inline-block font-semibold ${
                                      overRequestedBy > 0 ? "text-amber-700" : "text-blue-700"
                                    }`}
                                  >
                                    {manualTotal}
                                  </span>
                                ) : (
                                  <Input
                                    type="number"
                                    min="0"
                                    max={availTotal}
                                    value={dispatchQtys[line.item_id] ?? "0"}
                                    onChange={(e) =>
                                      setDispatchQtys((prev) => ({
                                        ...prev,
                                        [line.item_id]: e.target.value,
                                      }))
                                    }
                                    className={`ml-auto h-8 w-20 text-right ${
                                      overRequestedBy > 0 ? "border-amber-400 bg-amber-50/40" : ""
                                    }`}
                                  />
                                )}
                                {overRequestedBy > 0 && (
                                  <span className="text-[11px] font-semibold text-amber-700 whitespace-nowrap">
                                    +{overRequestedBy} over req
                                  </span>
                                )}
                              </div>
                            ) : (
                              line.dispatched_qty
                            )}
                          </td>
                          <td className="px-3 py-2 text-right">
                            {viewing.status === "in_transit" ? (
                              isPharmacist ? (
                                <Input
                                  type="number"
                                  min="0"
                                  max={line.dispatched_qty}
                                  value={receiveQtys[line.id] ?? String(line.dispatched_qty)}
                                  onChange={(e) =>
                                    setReceiveQtys((prev) => ({
                                      ...prev,
                                      [line.id]: e.target.value,
                                    }))
                                  }
                                  className="ml-auto h-8 w-20 text-right"
                                />
                              ) : (
                                <span className="text-xs text-slate-400">Pending</span>
                              )
                            ) : (
                              <span className="font-semibold text-emerald-700">
                                {line.received_qty}
                              </span>
                            )}
                          </td>
                          {(viewing.status === "in_transit" || viewing.status === "arrived") && (
                            <td className="px-3 py-2 text-right">
                              {liveShortage > 0 ? (
                                <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">
                                  -{liveShortage}
                                </span>
                              ) : (
                                <span className="text-xs text-slate-400">0</span>
                              )}
                            </td>
                          )}
                        </tr>

                        {canConfigureDispatch && mode === "manual" && (
                          <tr className="bg-slate-50/70">
                            <td colSpan={7} className="px-4 py-2.5">
                              {availBatches.length === 0 ? (
                                <p className="text-xs text-amber-700">
                                  No non-expired batches available in Indent for this medicine.
                                </p>
                              ) : (
                                <div className="space-y-1.5">
                                  <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                                    <span>Select Indent Batches ({line.item_name})</span>
                                    <span className={overRequestedBy > 0 ? "text-amber-700" : "text-blue-700"}>
                                      Picked: {manualTotal} / Req: {line.requested_qty}
                                      {overRequestedBy > 0 ? ` (+${overRequestedBy} extra)` : ""}
                                    </span>
                                  </div>
                                  <div className="grid gap-2 sm:grid-cols-2">
                                    {availBatches.map((batch) => (
                                      <div
                                        key={batch.id}
                                        className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                                      >
                                        <div className="min-w-0">
                                          <p className="font-mono font-semibold text-slate-800 truncate">
                                            {batch.batch_number}
                                          </p>
                                          <p className="text-[11px] text-slate-500">
                                            Exp: {formatDate(batch.expiry_date)} • Avail:{" "}
                                            <span className="font-semibold text-slate-700">
                                              {batch.quantity}
                                            </span>
                                          </p>
                                        </div>
                                        <Input
                                          type="number"
                                          min="0"
                                          max={batch.quantity}
                                          placeholder="0"
                                          value={picksMap[batch.id] ?? ""}
                                          onChange={(e) =>
                                            setDispatchBatchPicks((prev) => ({
                                              ...prev,
                                              [line.item_id]: {
                                                ...(prev[line.item_id] ?? {}),
                                                [batch.id]: e.target.value,
                                              },
                                            }))
                                          }
                                          className="h-7 w-20 text-right"
                                        />
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {(viewing.status === "requested" || viewing.status === "in_transit") && (
              <div className="space-y-3 border-t pt-3">
                {viewing.status === "requested" &&
                  isAdmin &&
                  (() => {
                    const overItems = viewing.items
                      .map((line) => ({
                        line,
                        qty: getConfiguredDispatchQty(line.item_id),
                      }))
                      .filter(({ line, qty }) => qty > line.requested_qty);

                    if (overItems.length === 0) return null;
                    return (
                      <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                        <strong>Warning:</strong> Dispatch quantity exceeds requested quantity for{" "}
                        {overItems
                          .map(
                            ({ line, qty }) =>
                              `${line.item_name} (sending ${qty} ${line.unit}, requested ${line.requested_qty})`
                          )
                          .join("; ")}
                        . You can still dispatch if intentional.
                      </div>
                    );
                  })()}
                <Input
                  value={actionNotes}
                  onChange={(e) => setActionNotes(e.target.value)}
                  placeholder={
                    viewing.status === "requested"
                      ? "Optional dispatch note..."
                      : isPharmacist
                      ? "Optional arrival / shortage note..."
                      : "Optional recall note..."
                  }
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    {(viewing.status === "requested" ||
                      (viewing.status === "in_transit" && isAdmin)) && (
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={handleCancel}
                        disabled={actionBusy}
                      >
                        <XCircle className="h-4 w-4" />
                        {viewing.status === "in_transit"
                          ? "Recall to Indent"
                          : "Cancel Indent"}
                      </Button>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {viewing.status === "requested" && isAdmin && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleDispatch}
                        disabled={actionBusy}
                      >
                        <Truck className="h-4 w-4" />
                        {actionBusy ? "Dispatching..." : "Dispatch (Mark In Transit)"}
                      </Button>
                    )}
                    {viewing.status === "in_transit" && isPharmacist && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleReceive}
                        disabled={actionBusy}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        {actionBusy ? "Confirming..." : "Confirm Arrived"}
                      </Button>
                    )}
                    {viewing.status === "in_transit" && !isPharmacist && (
                      <span className="text-xs font-medium text-slate-500">
                        Awaiting Pharmacist to confirm arrival
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
