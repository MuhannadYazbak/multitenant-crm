"use client";

import { useState, useEffect } from "react";
import { fetchAuditLogs } from "@/app/lib/api";
import { AuditLog } from "../types/auth";
import { useTranslations } from "next-intl";

export default function AuditLogTable({ tenantSlug }: { tenantSlug?: string }) {
  const t = useTranslations("AuditLogs");
  const tCommon = useTranslations("Common");
  const tAdmin = useTranslations("Admin");
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedDetails, setSelectedDetails] = useState<Record<string, any> | null>(null);

  useEffect(() => {
    const loadLogs = async () => {
      try {
        setLoading(true);
        setError("");
        const data = await fetchAuditLogs(tenantSlug);
        setLogs(data || []);
      } catch (err: any) {
        setError(err.message || "Failed to load audit logs");
      } finally {
        setLoading(false);
      }
    };

    loadLogs();
  }, [tenantSlug]);

  const formatDate = (dateStr?: string | null) => {
    if (!dateStr) return "N/A";
    const date = new Date(dateStr);
    return isNaN(date.getTime()) ? dateStr : date.toLocaleString();
  };

  return (
    <div className="p-4 sm:p-6 bg-white rounded-lg border border-slate-200 shadow-sm min-w-0">
      <div className="mb-4 sm:mb-6">
        <h2 className="text-lg sm:text-xl font-bold text-slate-800">{t("title")}</h2>
        <p className="text-xs sm:text-sm text-slate-500">
          {t("subtitle")}
        </p>
      </div>

      {error && (
        <div className="p-3 mb-4 bg-red-50 text-red-600 text-xs sm:text-sm rounded">
          {error}
        </div>
      )}

      {loading ? (
        <div className="p-6 text-center text-sm text-slate-400">{t("loading")}</div>
      ) : (
        <>
          {/* MOBILE CARD STACK (< 768px) */}
          <div className="md:hidden space-y-3">
            {logs.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-400 border border-slate-200 rounded-lg">
                {t("noLogs")}
              </div>
            ) : (
              logs.map((log) => (
                <div
                  key={log.id}
                  className="p-3.5 border border-slate-200 rounded-lg bg-slate-50/40 space-y-2.5 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-slate-800 break-all min-w-0">
                      {log.user_email || "System"}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200 shrink-0">
                      {log.action}
                    </span>
                  </div>

                  <div className="space-y-1 text-slate-600 border-t border-slate-100 pt-2">
                    <p>
                      <span className="font-medium text-slate-700">{t("timestamp")}:</span>{" "}
                      <span className="text-slate-500">{formatDate(log.created_at)}</span>
                    </p>
                    <p className="capitalize break-words">
                      <span className="font-medium text-slate-700">{t("resource")}:</span>{" "}
                      {log.resource || "-"}
                    </p>
                    <p className="font-mono text-[11px] text-slate-500 break-all">
                      <span className="font-sans font-medium text-slate-700">{t("ipAddress")}:</span>{" "}
                      {log.ip_address || "N/A"}
                    </p>
                  </div>

                  {log.details && Object.keys(log.details).length > 0 && (
                    <div className="pt-1 flex justify-end">
                      <button
                        onClick={() => setSelectedDetails(log.details || {})}
                        className="text-xs font-medium text-blue-600 hover:underline py-0.5"
                      >
                        {t("viewJson")}
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          {/* DESKTOP / TABLET TABLE (>= 768px) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-600 border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="p-3 whitespace-nowrap">{t("timestamp")}</th>
                  <th className="p-3 whitespace-nowrap">{t("user")}</th>
                  <th className="p-3 whitespace-nowrap">{t("action")}</th>
                  <th className="p-3 whitespace-nowrap">{t("resource")}</th>
                  <th className="p-3 whitespace-nowrap">{t("ipAddress")}</th>
                  <th className="p-3 text-right whitespace-nowrap">{t("details")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-slate-400">
                      {t("noLogs")}
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50 transition-colors">
                      <td className="p-3 text-xs text-slate-500 whitespace-nowrap">
                        {formatDate(log.created_at)}
                      </td>
                      <td className="p-3 font-medium text-slate-800">
                        {log.user_email || "System"}
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                          {log.action}
                        </span>
                      </td>
                      <td className="p-3 capitalize">{log.resource || "-"}</td>
                      <td className="p-3 text-xs font-mono text-slate-400">
                        {log.ip_address || "N/A"}
                      </td>
                      <td className="p-3 text-right whitespace-nowrap">
                        {log.details && Object.keys(log.details).length > 0 && (
                          <button
                            onClick={() => setSelectedDetails(log.details || {})}
                            className="text-xs text-blue-600 hover:underline"
                          >
                            {t("viewJson")}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Details Modal */}
      {selectedDetails && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white p-4 sm:p-6 rounded-lg w-full max-w-lg shadow-lg min-w-0">
            <h3 className="text-base sm:text-md font-bold text-slate-800 mb-3">{t("modalTitle")}</h3>
            <pre className="p-3 bg-slate-900 text-slate-100 text-xs rounded overflow-x-auto max-h-60 font-mono">
              {JSON.stringify(selectedDetails, null, 2)}
            </pre>
            <div className="flex justify-end mt-4">
              <button
                onClick={() => setSelectedDetails(null)}
                className="px-4 py-1.5 bg-slate-200 hover:bg-slate-300 rounded text-xs font-semibold text-slate-700"
              >
                {tCommon("close")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}