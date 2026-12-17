"use client";

import * as React from "react";
import { z } from "zod";
import { Pencil, Plus, RefreshCw, ShieldAlert } from "lucide-react";
import { apiFetch, formatDateTime } from "@/lib/client-api";
import type { User, UserRole } from "@/lib/types";
import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";

const createUserSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters"),
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  role: z.enum(["admin", "pharmacist"]),
});

const editUserSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters"),
  role: z.enum(["admin", "pharmacist"]),
  is_active: z.boolean(),
  password: z
    .string()
    .optional()
    .refine(
      (val) => !val || val.length >= 8,
      "New password must be at least 8 characters"
    ),
});

export function UsersView({ user }: { user: User }) {
  const [users, setUsers] = React.useState<User[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [createOpen, setCreateOpen] = React.useState(false);
  const [newName, setNewName] = React.useState("");
  const [newEmail, setNewEmail] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [newRole, setNewRole] = React.useState<UserRole>("pharmacist");

  const [editingUser, setEditingUser] = React.useState<User | null>(null);
  const [editName, setEditName] = React.useState("");
  const [editRole, setEditRole] = React.useState<UserRole>("pharmacist");
  const [editActive, setEditActive] = React.useState(true);
  const [editPassword, setEditPassword] = React.useState("");

  const [modalError, setModalError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  const loadUsers = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<User[]>("/users");
      setUsers(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load users");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  function openEditModal(target: User) {
    setModalError(null);
    setEditingUser(target);
    setEditName(target.name);
    setEditRole(target.role);
    setEditActive(target.is_active);
    setEditPassword("");
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setModalError(null);

    const parsed = createUserSchema.safeParse({
      name: newName,
      email: newEmail,
      password: newPassword,
      role: newRole,
    });
    if (!parsed.success) {
      setModalError(parsed.error.issues[0]?.message || "Invalid input");
      return;
    }

    setSaving(true);
    try {
      await apiFetch<User>("/users", {
        method: "POST",
        body: JSON.stringify(parsed.data),
      });
      setCreateOpen(false);
      setNewName("");
      setNewEmail("");
      setNewPassword("");
      setNewRole("pharmacist");
      await loadUsers();
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : "Failed to create user"
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!editingUser) return;
    setModalError(null);

    const parsed = editUserSchema.safeParse({
      name: editName,
      role: editRole,
      is_active: editActive,
      password: editPassword || undefined,
    });
    if (!parsed.success) {
      setModalError(parsed.error.issues[0]?.message || "Invalid input");
      return;
    }

    setSaving(true);
    try {
      await apiFetch<User>(`/users/${editingUser.id}`, {
        method: "PATCH",
        body: JSON.stringify(parsed.data),
      });
      setEditingUser(null);
      await loadUsers();
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : "Failed to update user"
      );
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(target: User) {
    setError(null);
    try {
      await apiFetch<User>(`/users/${target.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: !target.is_active }),
      });
      await loadUsers();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update user status"
      );
    }
  }

  return (
    <AppShell
      user={user}
      title="Staff Users"
      description="Create and manage Admin and Pharmacist accounts (Admin only)"
      actions={
        <>
          <Button
            variant="outline"
            size="sm"
            onClick={loadUsers}
            disabled={loading}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setModalError(null);
              setCreateOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Add Staff
          </Button>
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
          <CardTitle>Staff Directory ({users.length})</CardTitle>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-5 py-3">Name</th>
                <th className="px-5 py-3">Email</th>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Created</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => {
                const isSelf = u.id === user.id;
                return (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 font-medium text-slate-900">
                      {u.name}
                      {isSelf && (
                        <span className="ml-2 text-xs text-slate-400">
                          (You)
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-slate-600">{u.email}</td>
                    <td className="px-5 py-3">
                      <Badge
                        variant={u.role === "admin" ? "default" : "secondary"}
                      >
                        {u.role}
                      </Badge>
                    </td>
                    <td className="px-5 py-3">
                      <Badge variant={u.is_active ? "default" : "destructive"}>
                        {u.is_active ? "Active" : "Inactive"}
                      </Badge>
                    </td>
                    <td className="px-5 py-3 text-slate-500">
                      {formatDateTime(u.created_at)}
                    </td>
                    <td className="px-5 py-3 text-right space-x-2 whitespace-nowrap">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openEditModal(u)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </Button>
                      <Button
                        variant={u.is_active ? "destructive" : "default"}
                        size="sm"
                        disabled={isSelf}
                        onClick={() => toggleActive(u)}
                      >
                        {u.is_active ? "Deactivate" : "Activate"}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Create Staff Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Add Staff Account"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          {modalError && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {modalError}
            </div>
          )}
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-600">
              Full Name
            </label>
            <Input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. Priya Sharma"
              required
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-600">Email</label>
            <Input
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="priya@pharmacy.local"
              required
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-600">
              Password (min 8 chars)
            </label>
            <Input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-600">Role</label>
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as UserRole)}
              className="flex h-9 w-full rounded-md border border-input bg-white px-3 text-sm"
            >
              <option value="pharmacist">Pharmacist</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCreateOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Creating..." : "Create Account"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Staff Modal */}
      <Modal
        open={editingUser !== null}
        onClose={() => setEditingUser(null)}
        title={editingUser ? `Edit ${editingUser.name}` : ""}
        subtitle={editingUser?.email}
        maxWidthClass="max-w-md"
      >
        {editingUser && (
          <form onSubmit={handleUpdate} className="space-y-4">
            {modalError && (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {modalError}
              </div>
            )}
            {editingUser.id === user.id && (
              <div className="flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                You cannot remove your own Admin role or deactivate yourself.
              </div>
            )}
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">
                Full Name
              </label>
              <Input
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">Role</label>
              <select
                value={editRole}
                onChange={(e) => setEditRole(e.target.value as UserRole)}
                disabled={editingUser.id === user.id}
                className="flex h-9 w-full rounded-md border border-input bg-white px-3 text-sm disabled:opacity-50"
              >
                <option value="pharmacist">Pharmacist</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">
                Reset Password (optional)
              </label>
              <Input
                type="password"
                placeholder="Leave blank to keep current password"
                value={editPassword}
                onChange={(e) => setEditPassword(e.target.value)}
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={editActive}
                disabled={editingUser.id === user.id}
                onChange={(e) => setEditActive(e.target.checked)}
              />
              Account Active
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingUser(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : "Save Changes"}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </AppShell>
  );
}
