"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { apiFetch } from "@/app/lib/api";
import Link from "next/link";
import { useTranslations } from "next-intl";
import LanguageSwitcher from "./components/LanguageSwitcher";

interface UserAuthResponse {
  access_token: string;
  token_type: string;
  user: {
    id: number;
    tenant_id: number;
    company_name: string;
    tenant_type: string;
    email: string;
    full_name: string;
    roles: Array<{ id: number; name: string; permissions: string[] }>;
    permissions: string[];
    subscription_status: string;
  };
}

function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const router = useRouter();
  const searchParams = useSearchParams();
  const t = useTranslations("Login");

  // Display notice if redirected from expired session
  useEffect(() => {
    if (searchParams.get("expired") === "true") {
      setError("Your session has expired. Please log in again.");
    }
  }, [searchParams]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!email.trim() || !password.trim()) {
      setError("Please fill out all fields.");
      return;
    }

    setLoading(true);

    try {
      // Hit unified user authentication router
      const data = await apiFetch<UserAuthResponse>("/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: email.trim(),
          password: password.trim(),
        }),
      });

      const token = data?.access_token;
      const tenantSlug = data?.user?.company_name;

      if (token && tenantSlug) {
        const userRoles = data.user.roles || [];
        const primaryRole = userRoles[0]?.name || "User";

        // 1. Store auth info in localStorage for apiFetch calls
        localStorage.setItem("access_token", token);
        localStorage.setItem("tenant_slug", tenantSlug);
        localStorage.setItem("user_data", JSON.stringify(data.user));

        // 2. Set cookies for middleware and client proxy routing
        document.cookie = `auth_token=${token}; path=/; max-age=86400; SameSite=Lax`;
        document.cookie = `tenant_slug=${tenantSlug}; path=/; max-age=86400; SameSite=Lax`;
        document.cookie = `user_role=${primaryRole}; path=/; max-age=86400; SameSite=Lax`;

        // 3. Redirect to workspace page
        const roleNames = (data.user.roles || []).map((r) => r.name.trim().toLowerCase());
        const isManagerOrAdmin = roleNames.some((name) => name === "manager" || name === "admin");
        const isSubscriptionInactive =
          Boolean(data.user.subscription_status) && data.user.subscription_status !== "ACTIVE";

        if (isManagerOrAdmin && isSubscriptionInactive) {
          router.push(`/${tenantSlug}/mypage/subscription`);
        } else {
          router.push(`/${tenantSlug}/mypage`);
        }
        // router.push(`/${tenantSlug}/mypage`);
        // router.refresh();
      } else {
        setError("Invalid response from server. Missing user credentials or tenant details.");
      }
    } catch (err: any) {
      setError(err.message || "Invalid credentials. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-8 bg-white border border-slate-200 rounded-lg w-[350px] shadow-md">
      <div className="flex p-4 items-center justify-center">
        <LanguageSwitcher />
      </div>
      <h2 className="text-xl font-bold text-center mb-6 text-slate-800">
        {t("userTitle")}
      </h2>

      <form onSubmit={handleLogin} className="flex flex-col gap-4">
        <div>
          <label className="block mb-1 text-sm text-slate-600 font-medium">
            {t("email")}
          </label>
          <input
            suppressHydrationWarning
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="user@company.com"
            className="w-full p-2 border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
          />
        </div>

        <div>
          <label className="block mb-1 text-sm text-slate-600 font-medium">
            {t("password")}
          </label>
          <input
            suppressHydrationWarning
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="w-full p-2 border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
          />
        </div>

        {error && <p className="text-red-500 text-xs text-center">{error}</p>}

        <button
          suppressHydrationWarning
          type="submit"
          id="SignIn"
          disabled={loading}
          className={`p-2.5 rounded font-bold text-white text-sm transition ${loading
              ? "bg-slate-400 cursor-not-allowed"
              : "bg-blue-600 hover:bg-blue-700"
            }`}
        >
          {loading ? t("verifying") : t("signIn")}
        </button>
      </form>

      <div className="mt-6 text-center">
        <Link
          href="/admin/login"
          className="text-xs font-medium text-slate-400 hover:text-slate-600 transition underline underline-offset-4"
        >
          {t("goAdmin")}
        </Link>
      </div>

      <div className="flex items-center justify-between text-sm mt-4">
        <span className="text-gray-500">{t("forgot")}</span>
        <Link
          href="/forgot-password"
          className="text-blue-600 dark:text-blue-400 hover:underline font-medium text-xs"
        >
          {t("reset")}
        </Link>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="flex justify-center items-center min-h-screen bg-slate-50 font-sans">
      <Suspense fallback={<div className="text-slate-500 text-sm">Loading login...</div>}>
        <LoginForm />
      </Suspense>
    </div>
  );
}