"use client";

import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { AppLocale } from "@/i18n/routing";
import { Analytics } from "@vercel/analytics/next"


const LOCALE_OPTIONS: { value: AppLocale; label: string }[] = [
  { value: "en", label: "EN" },
  { value: "ar", label: "عربي" },
  { value: "he", label: "עברית" }
];

export default function LanguageSwitcher() {
  const router = useRouter();
  const locale = useLocale();

  const handleChange = (nextLocale: AppLocale) => {
    document.cookie = `NEXT_LOCALE=${nextLocale}; path=/; max-age=31536000; SameSite=Lax`;
    router.refresh();
  };

  return (
    <div>
      <Analytics />
    <div
      role="group"
      aria-label="Language selector"
      className="inline-flex items-center rounded-md bg-slate-700/80 p-0.5 border border-slate-600/60 shrink-0"
    >
      {LOCALE_OPTIONS.map((opt) => {
        const active = locale === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => handleChange(opt.value)}
            className={`px-2 py-1 text-[11px] sm:text-xs font-medium rounded transition whitespace-nowrap ${
              active
                ? "bg-sky-500 text-white shadow-sm"
                : "text-slate-300 hover:text-white"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
    </div>
  );
}