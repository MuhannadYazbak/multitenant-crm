import { Page } from "@playwright/test";

export async function useLocale(page: Page, locale: "en" | "ar" | "he" = "en") {
  const baseURL = process.env.PLAYWRIGHT_BASE_URL || "http://localhost:3000";
  const url = new URL(baseURL);

  await page.context().addCookies([
    {
      name: "NEXT_LOCALE",
      value: locale,
      domain: url.hostname,
      path: "/",
      sameSite: "Lax",
    },
  ]);
}