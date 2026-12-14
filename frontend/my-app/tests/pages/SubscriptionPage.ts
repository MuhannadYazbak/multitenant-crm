import { expect, type Locator, type Page } from "@playwright/test";

export type SubscriptionDurationMonths = 1 | 3 | 6 | 12;

export class SubscriptionPage {
  readonly page: Page;
  readonly heading: Locator;
  readonly durationSelect: Locator;
  readonly price: Locator;
  readonly checkoutButton: Locator;
  readonly backBtn: Locator;

  constructor(page: Page) {
    this.page = page;
    this.heading = page.getByRole("heading", { name: "Set Subscription Duration" });
    this.durationSelect = page.locator("select").first();
    this.price = page.getByText(/^price\s*:/i);
    this.checkoutButton = page.getByRole("button", { name: "Save Changes" });
    this.backBtn = page.getByRole("button", { name: "Back" });
  }

  async goto(tenantSlug: string): Promise<void> {
    await this.page.goto(`/${tenantSlug}/mypage/subscription`);
    await this.expectLoaded(tenantSlug);
  }

  async expectLoaded(tenantSlug?: string): Promise<void> {
    if (tenantSlug) {
      await expect(this.page).toHaveURL(new RegExp(`/${tenantSlug}/mypage/subscription(?:\\?.*)?$`));
    } else {
      await expect(this.page).toHaveURL(/\/mypage\/subscription(?:\/|\?|$)/);
    }
    await expect(this.heading.or(this.checkoutButton).first()).toBeVisible();
  }

  async selectDuration(months: SubscriptionDurationMonths): Promise<void> {
    await this.durationSelect.selectOption(String(months));
  }

  async submitCheckout(): Promise<void> {
    await this.checkoutButton.click();
  }

  async selectDurationAndCheckout(months: SubscriptionDurationMonths): Promise<void> {
    await this.selectDuration(months);
    await expect(this.price).toContainText(String(months * 29));
    await this.submitCheckout();
  }

  async back(): Promise<void> {
    await this.backBtn.click();
  }
}