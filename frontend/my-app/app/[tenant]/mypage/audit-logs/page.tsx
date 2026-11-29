"use client";

import { useParams, useRouter } from "next/navigation";
import AuditLogTable from "@/app/components/AuditLogTable";
import Navbar from "@/app/components/Navbar";
import { PermissionGate } from "@/app/components/PermissionGate";
import { useTranslations } from "next-intl";

export default function AuditLogsPage() {
  const params = useParams();
  const tenantSlug = params?.tenant as string;
  const tCommon = useTranslations("Common");
  const router = useRouter();

  return (
    <div className="bg-slate-900 text-slate-100 min-h-screen overflow-x-hidden">
      <Navbar tenantName={tenantSlug} />
      <div className="p-3 sm:p-6 max-w-7xl mx-auto">
        <div className="p-4">
          <button
              suppressHydrationWarning
              onClick={() => router.back()}
              className="bg-sky-500 text-white px-3 py-1.5 rounded hover:bg-sky-600 transition text-sm font-medium shrink-0"
              >
                ← {tCommon("back")}
              </button>
        </div>
        <PermissionGate
          permission="audit:read"
          fallback={
            <div className="text-red-400 bg-red-950/30 border border-red-800 p-4 rounded-lg text-sm">
              You do not have permission to view audit logs.
            </div>
          }
        >
          {/* Explicitly pass tenantSlug to the table component */}
          <div className="min-w-0">
            <AuditLogTable tenantSlug={tenantSlug} />
          </div>
        </PermissionGate>
      </div>
    </div>
  );
}