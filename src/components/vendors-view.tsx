"use client";

import * as React from "react";
import { Pencil, Plus, RefreshCw, Search, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/client-api";
import type { User, Vendor } from "@/lib/types";
import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";

export function VendorsView({ user }: { user: User }) {
  const [query, setQuery] = React.useState("");
  const [vendors, setVendors] = React.useState<Vendor[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Vendor | null>(null);
  const [form, setForm] = React.useState({
    code: "",
    name: "",
    contact_person: "",
    phone: "",
    email: "",
    gstin: "",
    address: "",
    is_active: true,
  });
  const [formError, setFormError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  const [deleting, setDeleting] = React.useState<Vendor | null>(null);
  const [deletingBusy, setDeletingBusy] = React.useState(false);

  const loadVendors = React.useCallback(async (search: string) => {
    setLoading(true);
    setError(null);
    try {
      const qs = search.trim() ? `?q=${encodeURIComponent(search.trim())}` : "";
      const data = await apiFetch<Vendor[]>(`/vendors${qs}`);
      setVendors(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load vendors");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadVendors("");
  }, [loadVendors]);

  function openCreate() {
    setEditing(null);
    setFormError(null);
    setForm({
      code: "",
      name: "",
      contact_person: "",
      phone: "",
      email: "",
      gstin: "",
      address: "",
      is_active: true,
    });
    setModalOpen(true);
  }

  function openEdit(v: Vendor) {
    setEditing(v);
    setFormError(null);
    setForm({
      code: v.code,
      name: v.name,
      contact_person: v.contact_person ?? "",
      phone: v.phone ?? "",
      email: v.email ?? "",
      gstin: v.gstin ?? "",
      address: v.address ?? "",
      is_active: v.is_active,
    });
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const payload = {
        code: form.code.trim(),
        name: form.name.trim(),
        contact_person: form.contact_person.trim() || null,
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        gstin: form.gstin.trim() || null,
        address: form.address.trim() || null,
        is_active: form.is_active,
      };
      if (editing) {
        await apiFetch<Vendor>(`/vendors/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch<Vendor>("/vendors", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
      setModalOpen(false);
      await loadVendors(query);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save vendor");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteConfirm() {
    if (!deleting) return;
    setDeletingBusy(true);
    setError(null);
    try {
      await apiFetch<void>(`/vendors/${deleting.id}`, { method: "DELETE" });
      setDeleting(null);
      await loadVendors(query);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete vendor");
      setDeleting(null);
    } finally {
      setDeletingBusy(false);
    }
  }

  return (
    <AppShell
      user={user}
      title="Vendors"
      description="Manage wholesale medicine distributors and suppliers (Admin only)"
      actions={
        <div className="flex items-center gap-2">
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Add Vendor
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => loadVendors(query)}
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

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle>Vendor Directory ({vendors.length})</CardTitle>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadVendors(query);
            }}
            className="flex w-full sm:w-auto items-center gap-2"
          >
            <div className="relative flex-1 sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search code, name, phone, GSTIN..."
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
                <th className="px-5 py-3">Code</th>
                <th className="px-5 py-3">Vendor Name</th>
                <th className="px-5 py-3">Contact / Phone</th>
                <th className="px-5 py-3">GSTIN</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!loading && vendors.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-slate-500">
                    No vendors added yet. Click &quot;Add Vendor&quot; to create one.
                  </td>
                </tr>
              )}
              {vendors.map((v) => (
                <tr key={v.id} className="hover:bg-slate-50">
                  <td className="px-5 py-3 font-mono text-xs text-slate-700">
                    {v.code}
                  </td>
                  <td className="px-5 py-3">
                    <p className="font-medium text-slate-900">{v.name}</p>
                    {v.address && (
                      <p className="text-xs text-slate-500 truncate max-w-xs">
                        {v.address}
                      </p>
                    )}
                  </td>
                  <td className="px-5 py-3 text-slate-600">
                    {[v.contact_person, v.phone].filter(Boolean).join(" • ") || "—"}
                  </td>
                  <td className="px-5 py-3 font-mono text-xs text-slate-600">
                    {v.gstin || "—"}
                  </td>
                  <td className="px-5 py-3">
                    <Badge variant={v.is_active ? "default" : "secondary"}>
                      {v.is_active ? "Active" : "Inactive"}
                    </Badge>
                  </td>
                  <td className="px-5 py-3 text-right whitespace-nowrap space-x-1.5">
                    <Button variant="outline" size="sm" onClick={() => openEdit(v)}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => setDeleting(v)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Create / Edit Vendor Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Vendor: ${editing.name}` : "Add Vendor"}
        maxWidthClass="max-w-xl"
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
                Vendor Code *
              </label>
              <Input
                value={form.code}
                onChange={(e) => setForm((p) => ({ ...p, code: e.target.value }))}
                placeholder="VEN-001"
                required
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">
                Vendor Name *
              </label>
              <Input
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="Cipla Distributors Pvt Ltd"
                required
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">
                Contact Person
              </label>
              <Input
                value={form.contact_person}
                onChange={(e) =>
                  setForm((p) => ({ ...p, contact_person: e.target.value }))
                }
                placeholder="Ramesh Verma"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">Phone</label>
              <Input
                value={form.phone}
                onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                placeholder="9876543210"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">Email</label>
              <Input
                type="email"
                value={form.email}
                onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                placeholder="orders@vendor.com"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">GSTIN</label>
              <Input
                value={form.gstin}
                onChange={(e) => setForm((p) => ({ ...p, gstin: e.target.value }))}
                placeholder="27ABCDE1234F1Z5"
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <label className="text-xs font-medium text-slate-600">
                Address
              </label>
              <Input
                value={form.address}
                onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-700 sm:col-span-2">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) =>
                  setForm((p) => ({ ...p, is_active: e.target.checked }))
                }
              />
              Active vendor
            </label>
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
              {saving ? "Saving..." : editing ? "Update Vendor" : "Create Vendor"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Vendor Confirmation Modal */}
      <Modal
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title="Delete Vendor"
        subtitle={deleting ? `${deleting.name} (${deleting.code})` : undefined}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Are you sure you want to delete this vendor?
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
              {deletingBusy ? "Deleting..." : "Delete Vendor"}
            </Button>
          </div>
        </div>
      </Modal>
    </AppShell>
  );
}
