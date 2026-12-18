"use client";

import * as React from "react";
import {
  CheckCircle2,
  FileText,
  Minus,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
} from "lucide-react";
import {
  apiFetch,
  formatCurrency,
  formatDate,
} from "@/lib/client-api";
import type {
  InvoiceDetail,
  ItemSummary,
  PaymentMethod,
  User,
} from "@/lib/types";
import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";

interface CartLine {
  item: ItemSummary;
  quantity: number;
}

export function PosView({ user }: { user: User }) {
  const [query, setQuery] = React.useState("");
  const [items, setItems] = React.useState<ItemSummary[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [cart, setCart] = React.useState<CartLine[]>([]);
  const [customerName, setCustomerName] = React.useState("Walk-in Customer");
  const [customerPhone, setCustomerPhone] = React.useState("");
  const [paymentMethod, setPaymentMethod] =
    React.useState<PaymentMethod>("cash");
  const [discount, setDiscount] = React.useState("0");
  const [submitting, setSubmitting] = React.useState(false);

  const [createdInvoice, setCreatedInvoice] =
    React.useState<InvoiceDetail | null>(null);

  const loadItems = React.useCallback(async (search: string) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ sellable_only: "true" });
      if (search.trim()) params.set("q", search.trim());
      const data = await apiFetch<ItemSummary[]>(`/items?${params.toString()}`);
      setItems(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load medicines"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadItems("");
  }, [loadItems]);

  function addToCart(item: ItemSummary) {
    if (item.total_stock <= 0) return;
    setError(null);
    setCart((prev) => {
      const existing = prev.find((line) => line.item.id === item.id);
      if (existing) {
        if (existing.quantity >= item.total_stock) return prev;
        return prev.map((line) =>
          line.item.id === item.id
            ? { ...line, quantity: line.quantity + 1 }
            : line
        );
      }
      return [...prev, { item, quantity: 1 }];
    });
  }

  function updateQuantity(itemId: number, nextQty: number) {
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((line) => line.item.id !== itemId));
      return;
    }
    setCart((prev) =>
      prev.map((line) => {
        if (line.item.id !== itemId) return line;
        const clamped = Math.min(nextQty, line.item.total_stock);
        return { ...line, quantity: clamped };
      })
    );
  }

  const estimate = React.useMemo(() => {
    let subtotal = 0;
    let tax = 0;
    for (const line of cart) {
      const lineSub = Number(line.item.sale_price) * line.quantity;
      const lineTax = (lineSub * Number(line.item.tax_percent)) / 100;
      subtotal += lineSub;
      tax += lineTax;
    }
    const disc = Math.max(0, Number(discount) || 0);
    const grand = Math.max(0, subtotal + tax - disc);
    return { subtotal, tax, disc, grand };
  }, [cart, discount]);

  async function handleCheckout(e: React.FormEvent) {
    e.preventDefault();
    if (cart.length === 0) return;

    const numericDiscount = Number(discount) || 0;
    if (numericDiscount < 0) {
      setError("Discount cannot be negative");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const invoice = await apiFetch<InvoiceDetail>("/invoices", {
        method: "POST",
        body: JSON.stringify({
          customer_name: customerName.trim() || "Walk-in Customer",
          customer_phone: customerPhone.trim() || null,
          discount: numericDiscount,
          payment_method: paymentMethod,
          items: cart.map((line) => ({
            item_id: line.item.id,
            quantity: line.quantity,
          })),
        }),
      });
      setCreatedInvoice(invoice);
      setCart([]);
      setCustomerName("Walk-in Customer");
      setCustomerPhone("");
      setDiscount("0");
      await loadItems(query);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to complete checkout"
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell
      user={user}
      title="POS Billing"
      description="Create sales invoices with automatic FEFO batch deduction and server-side pricing"
    >
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12 items-start">
        {/* Medicine Picker */}
        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle>Select Medicines</CardTitle>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                loadItems(query);
              }}
              className="flex w-full sm:w-auto gap-2"
            >
              <div className="relative flex-1 sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  placeholder="Search SKU, name, generic..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="pl-9"
                />
              </div>
              <Button type="submit" size="sm" variant="outline">
                Search
              </Button>
            </form>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                  <th className="px-4 py-2.5">Medicine</th>
                  <th className="px-4 py-2.5 text-right">Price</th>
                  <th className="px-4 py-2.5 text-right">Stock</th>
                  <th className="px-4 py-2.5">Earliest Exp</th>
                  <th className="px-4 py-2.5 text-right">Add</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {!loading && items.length === 0 && (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-8 text-center text-slate-500"
                    >
                      No medicines match your search.
                    </td>
                  </tr>
                )}
                {items.map((item) => {
                  const inCart =
                    cart.find((c) => c.item.id === item.id)?.quantity ?? 0;
                  const outOfStock = item.total_stock <= 0;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5">
                        <p className="font-medium text-slate-900">
                          {item.name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {item.sku} • {item.unit} • Tax{" "}
                          {Number(item.tax_percent).toFixed(0)}%
                        </p>
                      </td>
                      <td className="px-4 py-2.5 text-right font-medium text-slate-900">
                        {formatCurrency(item.sale_price)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <Badge
                          variant={
                            outOfStock
                              ? "destructive"
                              : item.is_low_stock
                              ? "warning"
                              : "default"
                          }
                        >
                          {item.total_stock}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-600">
                        {formatDate(item.earliest_expiry)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <Button
                          size="sm"
                          variant={inCart > 0 ? "secondary" : "default"}
                          disabled={outOfStock || inCart >= item.total_stock}
                          onClick={() => addToCart(item)}
                        >
                          <Plus className="h-3.5 w-3.5" />
                          {inCart > 0 ? `(${inCart})` : "Add"}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>

        {/* Cart & Checkout */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShoppingCart className="h-4 w-4 text-emerald-600" />
              Current Bill ({cart.length} item{cart.length === 1 ? "" : "s"})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCheckout} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600">
                    Customer Name
                  </label>
                  <Input
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Walk-in Customer"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600">
                    Customer Phone
                  </label>
                  <Input
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="Optional"
                  />
                </div>
              </div>

              {cart.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 py-8 text-center text-sm text-slate-500">
                  Add medicines from the left list to start billing.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {cart.map((line) => (
                    <div
                      key={line.item.id}
                      className="flex items-center justify-between gap-2 p-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900">
                          {line.item.name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {formatCurrency(line.item.sale_price)} / {line.item.unit} +{" "}
                          {Number(line.item.tax_percent).toFixed(0)}% tax
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="h-7 w-7"
                          onClick={() =>
                            updateQuantity(line.item.id, line.quantity - 1)
                          }
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </Button>
                        <Input
                          type="number"
                          min={1}
                          max={line.item.total_stock}
                          value={line.quantity}
                          onChange={(e) =>
                            updateQuantity(
                              line.item.id,
                              parseInt(e.target.value, 10) || 1
                            )
                          }
                          className="h-7 w-14 text-center px-1"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="h-7 w-7"
                          disabled={line.quantity >= line.item.total_stock}
                          onClick={() =>
                            updateQuantity(line.item.id, line.quantity + 1)
                          }
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </Button>
                        <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-medium text-slate-700 whitespace-nowrap">
                          {line.item.unit}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-red-600 hover:text-red-700"
                          onClick={() => updateQuantity(line.item.id, 0)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600">
                    Payment Method
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) =>
                      setPaymentMethod(e.target.value as PaymentMethod)
                    }
                    className="flex h-9 w-full rounded-md border border-input bg-white px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="cash">Cash</option>
                    <option value="upi">UPI</option>
                    <option value="card">Card</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600">
                    Discount (₹)
                  </label>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={discount}
                    onChange={(e) => setDiscount(e.target.value)}
                  />
                </div>
              </div>

              <div className="rounded-lg bg-slate-50 p-3.5 space-y-1.5 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Estimated Subtotal</span>
                  <span>{formatCurrency(estimate.subtotal)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Estimated Tax</span>
                  <span>{formatCurrency(estimate.tax)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Discount</span>
                  <span>- {formatCurrency(estimate.disc)}</span>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
                  <span>Estimated Total</span>
                  <span>{formatCurrency(estimate.grand)}</span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Final prices, taxes, and FEFO batch splits are verified by the
                  server on checkout.
                </p>
              </div>

              <Button
                type="submit"
                className="w-full"
                size="lg"
                disabled={cart.length === 0 || submitting}
              >
                {submitting ? "Processing Checkout..." : "Complete Sale & Generate Invoice"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Invoice Confirmation Modal */}
      <Modal
        open={createdInvoice !== null}
        onClose={() => setCreatedInvoice(null)}
        title={
          createdInvoice
            ? `Invoice ${createdInvoice.invoice_number} Created`
            : ""
        }
        subtitle={
          createdInvoice
            ? `Customer: ${createdInvoice.customer_name} • Grand Total: ${formatCurrency(createdInvoice.grand_total)}`
            : undefined
        }
      >
        {createdInvoice && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              FEFO stock batches deducted atomically.
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                    <th className="px-3 py-2">Medicine</th>
                    <th className="px-3 py-2">Batch (FEFO)</th>
                    <th className="px-3 py-2">Expiry</th>
                    <th className="px-3 py-2 text-right">Qty</th>
                    <th className="px-3 py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {createdInvoice.items.map((line) => (
                    <tr key={line.id}>
                      <td className="px-3 py-2 font-medium text-slate-900">
                        {line.item_name}
                      </td>
                      <td className="px-3 py-2 font-mono text-xs">
                        {line.batch_number}
                      </td>
                      <td className="px-3 py-2">
                        {formatDate(line.expiry_date)}
                      </td>
                      <td className="px-3 py-2 text-right">{line.quantity}</td>
                      <td className="px-3 py-2 text-right font-semibold">
                        {formatCurrency(line.line_total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="outline"
                onClick={() => setCreatedInvoice(null)}
              >
                New Sale
              </Button>
              <a
                href={`/api/proxy/invoices/${createdInvoice.id}/pdf`}
                target="_blank"
                rel="noreferrer"
              >
                <Button>
                  <FileText className="h-4 w-4" />
                  Open / Print PDF
                </Button>
              </a>
            </div>
          </div>
        )}
      </Modal>
    </AppShell>
  );
}
