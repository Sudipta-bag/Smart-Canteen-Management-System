"use client";

import {
  clearActionError,
  readApiError,
  reportActionError,
} from "@/lib/actionFeedback";
import React, { useEffect, useState } from "react";
import { Building2, Lock, Plus, Trash2 } from "lucide-react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { SessionUser } from "@/types/user";

interface DepartmentRow {
  id: string;
  name: string;
  code?: string | null;
}

export default function DepartmentsPage() {
  const [departments, setDepartments] = useState<DepartmentRow[]>([]);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadPage() {
    try {
      const [authRes, deptRes] = await Promise.all([
        fetch("/api/auth/login", { cache: "no-store" }),
        fetch("/api/departments", { cache: "no-store" }),
      ]);
      const authData = await authRes.json();
      if (authData?.authenticated && authData?.user) {
        setUser(authData.user);
      }
      const data = await deptRes.json();
      setDepartments(data.departments ?? []);
    } finally {
      setAuthLoaded(true);
    }
  }

  useEffect(() => {
    loadPage();
  }, []);

  const isAdmin =
    user?.role === "ADMIN" || user?.accountType === "ADMIN";

  async function handleAddDepartment(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/departments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, code }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to add department.");
        return;
      }
      setModalOpen(false);
      setName("");
      setCode("");
      loadPage();
    } catch {
      setError("Network error while adding department.");
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      const res = await fetch(`/api/departments?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        reportActionError(await readApiError(res, "Unable to delete department."));
        return;
      }
      clearActionError();
      loadPage();
    } catch {
      reportActionError("Network error while deleting department.");
    }
  }

  return (
    <DashboardLayout
      title="Departments"
      subtitle="Add and manage campus departments shown during Student & Faculty sign-up"
    >
      {authLoaded && !isAdmin ? (
        <Card className="p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <Lock className="h-6 w-6" />
          </div>
          <h2 className="mt-3 text-base font-extrabold text-[#141728]">
            Admin Access Only
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Only System Admins can add or remove campus departments.
          </p>
        </Card>
      ) : (
        <>
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-bold text-[#141728]">
                {departments.length} Active Campus Departments
              </p>
              <p className="text-xs text-slate-500">
                Departments added here immediately appear in Student &amp; Faculty
                account creation.
              </p>
            </div>

            <Button onClick={() => setModalOpen(true)}>
              <Plus className="h-4 w-4" />
              <span>Add Department</span>
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {departments.map((dept) => (
              <Card
                key={dept.id}
                className="flex items-center justify-between gap-3 p-4"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                    <Building2 className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-extrabold text-[#141728]">
                      {dept.name}
                    </p>
                    {dept.code && (
                      <Badge variant="info" className="mt-1">
                        {dept.code}
                      </Badge>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(dept.id)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer shrink-0"
                  title="Remove department"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </Card>
            ))}
          </div>

          <Modal
            open={modalOpen}
            onClose={() => setModalOpen(false)}
            title="Add New Campus Department"
          >
            <form onSubmit={handleAddDepartment} className="space-y-4">
              <Input
                label="Department Name *"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Data Science & AI"
              />
              <Input
                label="Short Code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="e.g. DSAI"
              />
              {error && (
                <p className="text-xs font-semibold text-rose-600">{error}</p>
              )}
              <Button type="submit" isLoading={loading} className="w-full">
                Save Department
              </Button>
            </form>
          </Modal>
        </>
      )}
    </DashboardLayout>
  );
}
