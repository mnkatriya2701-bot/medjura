"use client";

import React, { useState } from "react";
import { apiFetch } from "@/lib/portal-client";
import type { PortalRole, PortalUserSummary, SessionUser } from "@/lib/portal-constants";
import {
  ConfirmDialog,
  FormDialog,
  PortalCard,
  PortalHeading,
} from "./PortalUi";

export function UsersTab({
  currentUser,
  users,
  onUsersUpdated,
  onCurrentUserUpdated,
  onToast,
}: {
  currentUser: SessionUser;
  users: PortalUserSummary[];
  onUsersUpdated: (users: PortalUserSummary[]) => void;
  onCurrentUserUpdated: (user: SessionUser) => void;
  onToast: (msg: string) => void;
}) {
  const [name, setName] = useState("");
  const [userId, setUserId] = useState("");
  const [role, setRole] = useState<PortalRole>("mr");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const [curPw, setCurPw] = useState("");
  const [newName, setNewName] = useState(currentUser.name);
  const [newPw, setNewPw] = useState("");
  const [accErr, setAccErr] = useState("");

  const [editTarget, setEditTarget] = useState<PortalUserSummary | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PortalUserSummary | null>(null);

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const res = await apiFetch<{ users: PortalUserSummary[] }>("/api/admin/users", {
        method: "POST",
        body: JSON.stringify({ id: userId.trim(), name: name.trim(), role, password }),
      });
      onUsersUpdated(res.users);
      setName("");
      setUserId("");
      setPassword("");
      setRole("mr");
      onToast("User saved");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save user.");
    } finally {
      setSaving(false);
    }
  };

  const handleEditUser = async (vals: Record<string, string>) => {
    if (!editTarget) return;
    try {
      const res = await apiFetch<{ users: PortalUserSummary[] }>("/api/admin/users", {
        method: "PUT",
        body: JSON.stringify({
          oldId: editTarget.id,
          id: vals.id,
          name: vals.name,
          role: vals.role === "admin" ? "admin" : "mr",
          password: vals.pw,
        }),
      });
      onUsersUpdated(res.users);
      if (editTarget.id === currentUser.id) {
        onCurrentUserUpdated({
          id: vals.id,
          name: vals.name,
          role: vals.role === "admin" ? "admin" : "mr",
        });
      }
      setEditTarget(null);
      onToast("User updated");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not update user");
    }
  };

  const handleDeleteUser = async () => {
    if (!deleteTarget) return;
    try {
      const res = await apiFetch<{ users: PortalUserSummary[] }>(
        `/api/admin/users?id=${encodeURIComponent(deleteTarget.id)}`,
        { method: "DELETE" }
      );
      onUsersUpdated(res.users);
      setDeleteTarget(null);
      onToast("User removed");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not remove user");
    }
  };

  const handleUpdateMyAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setAccErr("");
    try {
      const res = await apiFetch<{ user: SessionUser }>("/api/admin/account", {
        method: "POST",
        body: JSON.stringify({
          currentPassword: curPw,
          newName: newName.trim(),
          newPassword: newPw,
        }),
      });
      onCurrentUserUpdated(res.user);
      setCurPw("");
      setNewPw("");
      onToast("Account updated");
    } catch (err) {
      setAccErr(err instanceof Error ? err.message : "Could not update account.");
    }
  };

  return (
    <>
      {deleteTarget && (
        <ConfirmDialog
          message={`Remove user "${deleteTarget.name}" (${deleteTarget.id})? Their doctor list and reports will also be removed.`}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={handleDeleteUser}
        />
      )}

      {editTarget && (
        <FormDialog
          title="Edit user"
          fields={[
            { key: "name", label: "Name" },
            { key: "id", label: "Login ID" },
            {
              key: "role",
              label: "Role",
              type: "select",
              options: [
                { value: "mr", label: "MR / Employee" },
                { value: "admin", label: "Admin" },
              ],
            },
            { key: "pw", label: "New password (leave empty to keep)" },
          ]}
          initialValues={{
            name: editTarget.name,
            id: editTarget.id,
            role: editTarget.role,
            pw: "",
          }}
          onCancel={() => setEditTarget(null)}
          onSave={handleEditUser}
        />
      )}

      <PortalCard>
        <PortalHeading>Add or reset user login</PortalHeading>
        <p className="text-xs text-[#66708f] dark:text-[#98a2c4] mb-2">
          Create separate logins for MR employees or additional Admins. Using an existing
          ID resets that user&apos;s password.
        </p>
        <form onSubmit={handleAddUser}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-xs text-[#66708f] dark:text-[#98a2c4] mb-1">
                Name
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2.5 border border-[#dde3f0] dark:border-[#2a3358] rounded-[10px] bg-[#f3f6fb] dark:bg-[#0f1426] text-sm"
              />
            </div>
            <div>
              <label className="block font-semibold text-xs text-[#66708f] dark:text-[#98a2c4] mb-1">
                Login ID
              </label>
              <input
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
                autoCapitalize="none"
                className="w-full px-3 py-2.5 border border-[#dde3f0] dark:border-[#2a3358] rounded-[10px] bg-[#f3f6fb] dark:bg-[#0f1426] text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-2.5">
            <div>
              <label className="block font-semibold text-xs text-[#66708f] dark:text-[#98a2c4] mb-1">
                Role
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value === "admin" ? "admin" : "mr")}
                className="w-full px-3 py-2.5 border border-[#dde3f0] dark:border-[#2a3358] rounded-[10px] bg-[#f3f6fb] dark:bg-[#0f1426] text-sm"
              >
                <option value="mr">MR / Employee</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-xs text-[#66708f] dark:text-[#98a2c4] mb-1">
                Password
              </label>
              <input
                type="text"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2.5 border border-[#dde3f0] dark:border-[#2a3358] rounded-[10px] bg-[#f3f6fb] dark:bg-[#0f1426] text-sm"
              />
            </div>
          </div>

          {error && <div className="text-sm text-[#c2392f] mt-2">{error}</div>}
          <button
            type="submit"
            disabled={saving}
            className="mt-3 px-4 py-2.5 rounded-[10px] bg-[#2f3e7e] text-white font-bold text-sm cursor-pointer disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save user"}
          </button>
        </form>
      </PortalCard>

      <PortalCard className="overflow-x-auto">
        <PortalHeading>All user accounts ({users.length})</PortalHeading>
        {users.length ? (
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="text-[#66708f] text-xs uppercase">
                <th className="p-2 border-b border-[#dde3f0] dark:border-[#2a3358] text-left">
                  Name
                </th>
                <th className="p-2 border-b border-[#dde3f0] dark:border-[#2a3358] text-left">
                  Login ID
                </th>
                <th className="p-2 border-b border-[#dde3f0] dark:border-[#2a3358] text-left">
                  Role
                </th>
                <th className="p-2 border-b border-[#dde3f0] dark:border-[#2a3358] text-right" />
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="p-2 border-b border-[#dde3f0] dark:border-[#2a3358]">
                    {u.name}
                    {u.id === currentUser.id && (
                      <span className="ml-1.5 text-[11px] text-[#6DB530] font-semibold">
                        (you)
                      </span>
                    )}
                  </td>
                  <td className="p-2 border-b border-[#dde3f0] dark:border-[#2a3358]">
                    {u.id}
                  </td>
                  <td className="p-2 border-b border-[#dde3f0] dark:border-[#2a3358]">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        u.role === "admin"
                          ? "bg-[#2f3e7e]/15 text-[#2f3e7e] dark:text-[#8ea1f2]"
                          : "bg-[#8dc63f]/25 text-[#3a6310] dark:text-[#a6e05c]"
                      }`}
                    >
                      {u.role === "admin" ? "Admin" : "MR"}
                    </span>
                  </td>
                  <td className="p-2 border-b border-[#dde3f0] dark:border-[#2a3358] text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => setEditTarget(u)}
                      className="text-xs text-[#2f3e7e] dark:text-[#8ea1f2] border border-[#2f3e7e] dark:border-[#8ea1f2] rounded-lg px-2.5 py-0.5 mr-1.5 cursor-pointer"
                    >
                      Edit
                    </button>
                    {u.id !== currentUser.id && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(u)}
                        className="text-xs text-[#c2392f] dark:text-[#e5766c] border border-[#c2392f] dark:border-[#e5766c] rounded-lg px-2.5 py-0.5 cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="text-sm text-[#66708f]">No users yet.</p>
        )}
      </PortalCard>

      <PortalCard>
        <PortalHeading>My login settings</PortalHeading>
        <p className="text-xs text-[#66708f] dark:text-[#98a2c4] mb-2">
          Signed in as <b>{currentUser.id}</b>
        </p>
        <form onSubmit={handleUpdateMyAccount}>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-xs text-[#66708f] dark:text-[#98a2c4] mb-1">
                Display name
              </label>
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="w-full px-3 py-2.5 border border-[#dde3f0] dark:border-[#2a3358] rounded-[10px] bg-[#f3f6fb] dark:bg-[#0f1426] text-sm"
              />
            </div>
            <div>
              <label className="block font-semibold text-xs text-[#66708f] dark:text-[#98a2c4] mb-1">
                Current password
              </label>
              <input
                type="password"
                value={curPw}
                onChange={(e) => setCurPw(e.target.value)}
                className="w-full px-3 py-2.5 border border-[#dde3f0] dark:border-[#2a3358] rounded-[10px] bg-[#f3f6fb] dark:bg-[#0f1426] text-sm"
              />
            </div>
            <div>
              <label className="block font-semibold text-xs text-[#66708f] dark:text-[#98a2c4] mb-1">
                New password (optional)
              </label>
              <input
                type="password"
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
                className="w-full px-3 py-2.5 border border-[#dde3f0] dark:border-[#2a3358] rounded-[10px] bg-[#f3f6fb] dark:bg-[#0f1426] text-sm"
              />
            </div>
          </div>
          {accErr && <div className="text-sm text-[#c2392f] mt-2">{accErr}</div>}
          <button
            type="submit"
            className="mt-3 px-4 py-2.5 rounded-[10px] bg-[#2f3e7e] text-white font-bold text-sm cursor-pointer"
          >
            Update my account
          </button>
        </form>
      </PortalCard>
    </>
  );
}
