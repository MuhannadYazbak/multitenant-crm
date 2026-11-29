"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import LanguageSwitcher from "./LanguageSwitcher";

interface AdminNavbarProps {
  roleLabel?: string;
  userEmail?: string;
  onLogout?: () => void;
}

export default function AdminNavbar({
  roleLabel,
  userEmail,
  onLogout,
}: AdminNavbarProps) {
  const t = useTranslations("AdminNavbar");

  const handleLogout = () => {
    if (onLogout) {
      onLogout();
      return;
    }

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

  return (
    <header className="w-full flex items-center justify-between gap-2 sm:gap-4 px-3 sm:px-6 py-3 sm:py-4 bg-slate-950 border-b border-slate-800 text-white shadow-md relative z-20">
      <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
        <span className="hidden sm:inline-block text-[11px] font-mono bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 px-2 py-1 rounded shrink-0 whitespace-nowrap">
          {t("consoleBadge")}
        </span>

        <div className="min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-sm sm:text-base font-bold text-white truncate">
              {t("brandTitle")}
            </span>
            {roleLabel && (
              <span className="hidden md:inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 shrink-0 whitespace-nowrap">
                {roleLabel.toUpperCase()}
              </span>
            )}
          </div>
          {userEmail && (
            <p className="hidden lg:block text-[11px] text-slate-400 truncate" dir="ltr">
              {userEmail}
            </p>
          )}
        </div>

        <Link
          href="/"
          className="text-xs sm:text-sm text-slate-300 hover:text-indigo-400 transition whitespace-nowrap shrink-0 ms-1 sm:ms-2"
        >
          {t("tenantPortal")}
        </Link>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
        <LanguageSwitcher />

        <button
          suppressHydrationWarning
          type="button"
          onClick={handleLogout}
          className="bg-red-600/20 hover:bg-red-600/30 text-red-400 border border-red-500/30 text-xs sm:text-sm px-2.5 sm:px-3 py-1.5 rounded transition font-medium whitespace-nowrap shrink-0"
        >
          {t("logout")}
        </button>
      </div>
    </header>
  );
}