"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import AdminNavbar from "@/app/components/AdminNavBar";
import AuditLogTable from "@/app/components/AuditLogTable";

interface Role {
  id: number;
  name: string;
}

interface UserData {
  id: number;
  email: string;
  roles: Role[];
  permissions: string[];
}

interface Tenant {
  id: number;
  company_name: string;
  tenant_type: string;
  status: "active" | "frozen" | "deleted";
  created_at: string;
}

export default function AdminDashboardPage() {
  const router = useRouter();
  const t = useTranslations("Admin");
  const tCommon = useTranslations("Common");

  const [currentUser, setCurrentUser] = useState<UserData | null>(null);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [activeTab, setActiveTab] = useState<"tenants" | "audit">("tenants");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // Modal State for Adding Tenant
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [companyName, setCompanyName] = useState("");
  const [password, setPassword] = useState("");
  const [tenantType, setTenantType] = useState<"general" | "insurance" | "legal">("general");
  const [provisioning, setProvisioning] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

  // Verify Admin Session & RBAC Permissions
  useEffect(() => {
    const rawUserData = localStorage.getItem("user_data");
    const token = localStorage.getItem("admin_token") || localStorage.getItem("access_token");

    if (!token || !rawUserData) {
      router.push("/admin/login");
      return;
    }

    try {
      const parsedUser: UserData = JSON.parse(rawUserData);
      const isSuperAdminOrAdmin = parsedUser.roles?.some((r) =>
        ["super_admin", "admin"].includes(r.name)
      );

      if (!isSuperAdminOrAdmin) {
        setError("Access Denied: You do not have permission to view the Admin Console.");
        setTimeout(() => router.push("/"), 2000);
        return;
      }

      setCurrentUser(parsedUser);
      fetchTenants(token);
    } catch (err) {
      localStorage.clear();
      router.push("/admin/login");
    }
  }, [router]);

  const fetchTenants = async (token: string) => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/tenants`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (res.status === 401 || res.status === 403) {
        handleLogout();
        return;
      }

      if (!res.ok) throw new Error("Failed to load tenant workspace registry.");

      const data = await res.json();
      setTenants(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleStatusChange = async (companyName: string, newStatus: string) => {
    const token = localStorage.getItem("admin_token") || localStorage.getItem("access_token");
    if (!token) return;

    setActionLoading(companyName);
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/admin/tenants/${companyName}/status`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ status: newStatus }),
        }
      );

      if (res.status === 403) {
        throw new Error("RBAC Error: Super Admin privileges required to alter tenant lifecycles.");
      }

      if (!res.ok) throw new Error("Failed to update workspace status.");

      await fetchTenants(token);
    } catch (err: any) {
      alert(err.message || "Failed to update tenant status");
    } finally {
      setActionLoading(null);
    }
  };

  const handleCreateTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem("admin_token") || localStorage.getItem("access_token");
    if (!token) return;

    setProvisioning(true);
    setModalError(null);

    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/tenants`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          company_name: companyName,
          password: password,
          tenant_type: tenantType,
        }),
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.detail || "Failed to provision workspace.");
      }

      setCompanyName("");
      setPassword("");
      setTenantType("general");
      setIsModalOpen(false);

      await fetchTenants(token);
    } catch (err: any) {
      setModalError(err.message);
    } finally {
      setProvisioning(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("admin_token");
    localStorage.removeItem("access_token");
    localStorage.removeItem("user_data");
    localStorage.removeItem("tenant_slug");

    document.cookie =
      "admin_token=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax";
    document.cookie =
      "auth_token=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax";
    document.cookie =
      "user_role=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax";
    document.cookie =
      "tenant_slug=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax";

    window.location.href = "/admin/login";
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 text-slate-100 flex items-center justify-center font-sans">
        <p className="text-slate-400">{tCommon("loading")}</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 font-sans overflow-x-hidden">
      {/* Top Admin Navbar with Language Switcher */}
      <AdminNavbar
        roleLabel={currentUser?.roles[0]?.name}
        userEmail={currentUser?.email}
        onLogout={handleLogout}
      />

      <div className="p-3 sm:p-6 md:p-10">
        <div className="max-w-6xl mx-auto space-y-4 sm:space-y-6">
          {/* Page Title & Primary Action Bar */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-slate-800 p-4 sm:p-6 rounded-xl border border-slate-700 shadow-lg">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                <h1 className="text-xl sm:text-2xl font-bold text-white">
                  {t("title")}
                </h1>
                {currentUser && (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 shrink-0">
                    {currentUser.roles[0]?.name.toUpperCase() || "ADMIN"}
                  </span>
                )}
              </div>
              <p className="text-slate-400 text-xs sm:text-sm mt-1">
                {t("subtitle")}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="w-full sm:w-auto px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-medium rounded-lg transition-colors shadow-sm whitespace-nowrap text-center shrink-0"
            >
              {t("addTenant")}
            </button>
          </div>

          {error && (
            <div className="p-3 sm:p-4 bg-red-500/10 border border-red-500/30 text-red-400 rounded-xl text-xs sm:text-sm">
              {error}
            </div>
          )}

          {/* View Selection Tabs */}
          <div className="flex overflow-x-auto border-b border-slate-700 gap-4">
            <button
              type="button"
              onClick={() => setActiveTab("tenants")}
              className={`pb-3 text-xs sm:text-sm font-semibold transition-colors border-b-2 whitespace-nowrap shrink-0 ${
                activeTab === "tenants"
                  ? "border-indigo-500 text-indigo-400"
                  : "border-transparent text-slate-400 hover:text-slate-200"
              }`}
            >
              {t("tenantsTab")} ({tenants.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("audit")}
              className={`pb-3 text-xs sm:text-sm font-semibold transition-colors border-b-2 whitespace-nowrap shrink-0 ${
                activeTab === "audit"
                  ? "border-indigo-500 text-indigo-400"
                  : "border-transparent text-slate-400 hover:text-slate-200"
              }`}
            >
              {t("auditTab")}
            </button>
          </div>

          {/* --- Tenants View --- */}
          {activeTab === "tenants" && (
            <>
              {/* MOBILE CARD STACK (< 768px) */}
              <div className="md:hidden space-y-3">
                {tenants.length === 0 ? (
                  <div className="bg-slate-800 border border-slate-700 rounded-xl p-6 text-center text-sm text-slate-500">
                    {t("noTenants")}
                  </div>
                ) : (
                  tenants.map((tenant) => (
                    <div
                      key={tenant.id}
                      className="bg-slate-800 border border-slate-700 rounded-xl p-4 shadow-md space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span
                              dir="ltr"
                              className="text-xs text-slate-500 font-mono shrink-0"
                            >
                              #{tenant.id}
                            </span>
                            <p className="font-semibold text-white text-base break-words">
                              {tenant.company_name}
                            </p>
                          </div>
                          <p className="uppercase text-xs tracking-wider font-semibold text-indigo-400 mt-1">
                            {tenant.tenant_type}
                          </p>
                        </div>

                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 ${
                            tenant.status === "active"
                              ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                              : tenant.status === "frozen"
                              ? "bg-amber-500/10 text-amber-400 border border-amber-500/20"
                              : "bg-rose-500/10 text-rose-400 border border-rose-500/20"
                          }`}
                        >
                          {t(tenant.status.toUpperCase())}
                        </span>
                      </div>

                      <div className="pt-2.5 border-t border-slate-700/80 flex flex-wrap gap-2">
                        {tenant.status !== "active" && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(tenant.company_name, "active")}
                            disabled={actionLoading === tenant.company_name}
                            className="flex-1 py-1.5 px-3 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 border border-emerald-500/30 rounded-md text-xs font-medium transition-colors text-center"
                          >
                            {t("activate")}
                          </button>
                        )}
                        {tenant.status !== "frozen" && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(tenant.company_name, "frozen")}
                            disabled={actionLoading === tenant.company_name}
                            className="flex-1 py-1.5 px-3 bg-amber-600/20 hover:bg-amber-600/30 text-amber-400 border border-amber-500/30 rounded-md text-xs font-medium transition-colors text-center"
                          >
                            {t("freeze")}
                          </button>
                        )}
                        {tenant.status !== "deleted" && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(tenant.company_name, "deleted")}
                            disabled={actionLoading === tenant.company_name}
                            className="flex-1 py-1.5 px-3 bg-rose-600/20 hover:bg-rose-600/30 text-rose-400 border border-rose-500/30 rounded-md text-xs font-medium transition-colors text-center"
                          >
                            {t("deleteTenant")}
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* DESKTOP / TABLET TABLE (>= 768px) */}
              <div className="hidden md:block bg-slate-800 border border-slate-700 rounded-xl overflow-hidden shadow-xl">
                <div className="overflow-x-auto">
                  <table className="w-full text-start text-sm text-slate-300">
                    <thead className="bg-slate-900/50 uppercase text-xs tracking-wider text-slate-400 border-b border-slate-700">
                      <tr>
                        <th className="px-6 py-4 whitespace-nowrap">{t("id")}</th>
                        <th className="px-6 py-4 whitespace-nowrap">{t("companyName")}</th>
                        <th className="px-6 py-4 whitespace-nowrap">{t("vertical")}</th>
                        <th className="px-6 py-4 whitespace-nowrap">{t("status")}</th>
                        <th className="px-6 py-4 text-end whitespace-nowrap">
                          {t("lifecycleActions")}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-700/60">
                      {tenants.map((tenant) => (
                        <tr key={tenant.id} className="hover:bg-slate-700/30 transition-colors">
                          <td dir="ltr" className="px-6 py-4 text-slate-500 font-mono">
                            #{tenant.id}
                          </td>
                          <td className="px-6 py-4 font-medium text-white">
                            {tenant.company_name}
                          </td>
                          <td className="px-6 py-4 uppercase text-xs tracking-wider font-semibold text-indigo-400">
                            {tenant.tenant_type}
                          </td>
                          <td className="px-6 py-4">
                            <span
                              className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${
                                tenant.status === "active"
                                  ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                                  : tenant.status === "frozen"
                                  ? "bg-amber-500/10 text-amber-400 border border-amber-500/20"
                                  : "bg-rose-500/10 text-rose-400 border border-rose-500/20"
                              }`}
                            >
                              {t(tenant.status.toUpperCase())}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-end whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              {tenant.status !== "active" && (
                                <button
                                  type="button"
                                  onClick={() => handleStatusChange(tenant.company_name, "active")}
                                  disabled={actionLoading === tenant.company_name}
                                  className="px-3 py-1.5 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 border border-emerald-500/30 rounded-md text-xs font-medium transition-colors"
                                >
                                  {t("activate")}
                                </button>
                              )}
                              {tenant.status !== "frozen" && (
                                <button
                                  type="button"
                                  onClick={() => handleStatusChange(tenant.company_name, "frozen")}
                                  disabled={actionLoading === tenant.company_name}
                                  className="px-3 py-1.5 bg-amber-600/20 hover:bg-amber-600/30 text-amber-400 border border-amber-500/30 rounded-md text-xs font-medium transition-colors"
                                >
                                  {t("freeze")}
                                </button>
                              )}
                              {tenant.status !== "deleted" && (
                                <button
                                  type="button"
                                  onClick={() => handleStatusChange(tenant.company_name, "deleted")}
                                  disabled={actionLoading === tenant.company_name}
                                  className="px-3 py-1.5 bg-rose-600/20 hover:bg-rose-600/30 text-rose-400 border border-rose-500/30 rounded-md text-xs font-medium transition-colors"
                                >
                                  {t("deleteTenant")}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                      {tenants.length === 0 && (
                        <tr>
                          <td colSpan={5} className="px-6 py-8 text-center text-slate-500">
                            {t("noTenants")}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {/* --- Audit Logs View --- */}
          {activeTab === "audit" && (
            <div className="min-w-0">
              <AuditLogTable />
            </div>
          )}
        </div>
      </div>

      {/* --- Provision Tenant Modal --- */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-slate-800 border border-slate-700 rounded-2xl w-full max-w-md p-4 sm:p-6 shadow-2xl relative">
            <h3 className="text-lg sm:text-xl font-bold text-white mb-1">
              {t("modalTitle")}
            </h3>
            <p className="text-slate-400 text-xs mb-4">{t("modalSubtitle")}</p>

            {modalError && (
              <div className="mb-4 p-3 bg-red-500/10 border border-red-500/30 text-red-400 rounded-lg text-xs">
                {modalError}
              </div>
            )}

            <form onSubmit={handleCreateTenant} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 uppercase mb-1">
                  {t("companyIdLabel")}
                </label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder={t("companyIdPlaceholder")}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-slate-100 text-sm focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 uppercase mb-1">
                  {t("passwordLabel")}
                </label>
                <input
                  type="password"
                  required
                  dir="ltr"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-slate-100 text-sm focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 uppercase mb-1">
                  {t("verticalLabel")}
                </label>
                <select
                  value={tenantType}
                  onChange={(e: any) => setTenantType(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-slate-100 text-sm focus:outline-none focus:border-indigo-500"
                >
                  <option value="general">{t("verticalGeneral")}</option>
                  <option value="insurance">{t("verticalInsurance")}</option>
                  <option value="legal">{t("verticalLegal")}</option>
                </select>
              </div>

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 sm:gap-3 mt-6 pt-3 border-t border-slate-700">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="w-full sm:w-auto px-4 py-2 bg-slate-700 hover:bg-slate-600 text-slate-300 text-sm font-medium rounded-lg transition-colors"
                >
                  {tCommon("cancel")}
                </button>
                <button
                  type="submit"
                  disabled={provisioning}
                  className="w-full sm:w-auto px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50"
                >
                  {provisioning ? t("provisioning") : t("createTenant")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}