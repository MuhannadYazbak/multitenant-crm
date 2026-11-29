import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  locales: ["en", "ar", "he"],
  defaultLocale: "en",
  localePrefix: "never"
});

export type AppLocale = (typeof routing.locales)[number];

export const RTL_LOCALES: ReadonlySet<string> = new Set(["ar", "he"]);

export function isRtlLocale(locale: string): boolean {
  return RTL_LOCALES.has(locale);
}