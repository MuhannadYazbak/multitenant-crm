import { test, expect } from "@playwright/test";
import { TenantLoginPage } from "../pages/TenantLoginPage";
import { SubscriptionPage } from "../pages/SubscriptionPage";
import { useLocale } from "../helpers/locale";

const INACTIVE_TENANT_SLUG = process.env.E2E_INACTIVE_TENANT_SLUG ?? "acme";
const NON_MANAGER_EMAIL = process.env.E2E_NON_MANAGER_EMAIL ?? "editor@acme.com";
const NON_MANAGER_PASSWORD = process.env.E2E_NON_MANAGER_PASSWORD ?? "my@1234";
const MANAGER_EMAIL = process.env.E2E_MANAGER_EMAIL ?? "john.doe@acme.com";
const MANAGER_PASSWORD = process.env.E2E_MANAGER_PASSWORD ?? "my@1234";

test.describe("Tenant Subscription Gating & Renewal Suite", () => {
  let tenantLogin: TenantLoginPage;
  let subscriptionPage: SubscriptionPage;

  test.beforeEach(async ({ page, context }) => {
    await context.clearCookies();
    await useLocale(page, "en");
    await page.goto("/");
    await page.evaluate(() => localStorage.clear());

    tenantLogin = new TenantLoginPage(page);
    subscriptionPage = new SubscriptionPage(page);
  });

  test("blocks non-manager user when tenant subscription is inactive", async ({ page }) => {
    await tenantLogin.goto();
    await tenantLogin.login(NON_MANAGER_EMAIL, NON_MANAGER_PASSWORD);

    await expect(tenantLogin.errorMessage).toBeVisible();
    await expect(tenantLogin.errorMessage).toContainText(
      "Tenant subscription is inactive or expired. Please contact your manager."
    );
    await expect(page).toHaveURL(/\/$/);
  });

  test("redirects manager of inactive tenant to subscription page and updates price by duration", async ({
    page,
  }) => {
    await tenantLogin.goto();
    await tenantLogin.login(MANAGER_EMAIL, MANAGER_PASSWORD);

    await subscriptionPage.expectLoaded(INACTIVE_TENANT_SLUG);

    await subscriptionPage.selectDuration(1);
    await expect(subscriptionPage.price).toContainText("29");

    await subscriptionPage.selectDuration(3);
    await expect(subscriptionPage.price).toContainText("87");

    await subscriptionPage.selectDuration(6);
    await expect(subscriptionPage.price).toContainText("174");

    await subscriptionPage.selectDuration(12);
    await expect(subscriptionPage.price).toContainText("348");
  });

  test("initiates checkout request when saving selected duration", async ({ page }) => {
    await tenantLogin.goto();
    await tenantLogin.login(MANAGER_EMAIL, MANAGER_PASSWORD);
    await subscriptionPage.expectLoaded(INACTIVE_TENANT_SLUG);

    await subscriptionPage.selectDuration(3);
    await expect(subscriptionPage.price).toContainText("87");

    // Intercepts or observes the checkout/subscription request triggered on Save Changes
    const checkoutRequestPromise = page.waitForRequest(
      (req) =>
        req.method() === "POST" &&
        (req.url().includes("checkout") || req.url().includes("subscription")),
      { timeout: 15000 }
    );

    await subscriptionPage.submitCheckout();
    const request = await checkoutRequestPromise;
    expect(request.url()).toBeTruthy();
  });
  test("Checks Manager clicking on back", async ({ page }) => {
    await tenantLogin.goto();
    await tenantLogin.login(MANAGER_EMAIL, MANAGER_PASSWORD);
    await subscriptionPage.expectLoaded(INACTIVE_TENANT_SLUG);
    await subscriptionPage.back();
    await expect(page).toHaveURL("/");
  });
});