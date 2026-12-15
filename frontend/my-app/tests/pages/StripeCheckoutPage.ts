import { expect, type FrameLocator, type Locator, type Page } from "@playwright/test";

export interface CardPaymentDetails {
  email?: string;
  cardNumber: string;
  expiry: string; // e.g. "12/29" or "01/20" (past date for expired card)
  cvc: string;
  cardholderName?: string;
  country?: string; // ISO 2-letter code, e.g. "IL" or "US"
}

export class StripeCheckoutPage {
  readonly page: Page;
  readonly frame: FrameLocator;

  readonly backToMerchantLink: Locator;
  readonly emailInput: Locator;
  readonly cardNumberInput: Locator;
  readonly expiryInput: Locator;
  readonly cvcInput: Locator;
  readonly nameInput: Locator;
  readonly countrySelect: Locator;
  readonly submitButton: Locator;

  readonly cardNumberError: Locator;
  readonly expiryError: Locator;
  readonly cvcError: Locator;
  readonly paymentDeclineError: Locator;

  constructor(page: Page) {
    this.page = page;
    // Outer hosted checkout controls
    this.backToMerchantLink = page.getByTestId("business-link");

    // Payment form sits inside the visible elements-inner-habanero Stripe iframe
    this.frame = page
      .frameLocator('iframe[src*="elements-inner-habanero"], iframe[name^="__privateStripeFrame"]')
      .first();

    this.emailInput = this.frame.locator("#linkAuthentication-emailInput");
    this.cardNumberInput = this.frame.locator("#payment-numberInput");
    this.expiryInput = this.frame.locator("#payment-expiryInput");
    this.cvcInput = this.frame.locator("#payment-cvcInput");
    this.nameInput = this.frame.locator("#payment-nameInput");
    this.countrySelect = this.frame.locator("#payment-countryInput");
    this.submitButton = this.frame.getByTestId("payment-form-submit-button");

    this.cardNumberError = this.frame.locator("#Field-numberError");
    this.expiryError = this.frame.locator("#Field-expiryError");
    this.cvcError = this.frame.locator("#Field-cvcError");
    this.paymentDeclineError = this.frame
      .locator('[role="alert"], .p-FieldsetErrors, [data-testid="payment-error"]')
      .first();
  }

  async expectLoaded(): Promise<void> {
    await expect(this.page).toHaveURL(/checkout\.stripe\.com/, { timeout: 50000 });
    await expect(this.cardNumberInput).toBeVisible({ timeout: 50000 });
  }

  async fillCardDetails(details: CardPaymentDetails): Promise<void> {
    await this.expectLoaded();

    if (details.email && (await this.emailInput.isVisible())) {
      await this.emailInput.fill(details.email);
    }

    await this.cardNumberInput.fill(details.cardNumber);
    await this.expiryInput.fill(details.expiry);
    await this.cvcInput.fill(details.cvc);

    if (details.cardholderName && (await this.nameInput.isVisible())) {
      await this.nameInput.fill(details.cardholderName);
    }

    if (details.country && (await this.countrySelect.isVisible())) {
      await this.countrySelect.selectOption(details.country);
    }
  }

  async submit(): Promise<void> {
    await expect(this.submitButton).toBeEnabled({ timeout: 10000 });
    await this.submitButton.click();
  }

  async payWithCard(details: CardPaymentDetails): Promise<void> {
    await this.fillCardDetails(details);
    await this.submit();
  }

  async expectDeclinedOrError(): Promise<void> {
    const anyError = this.paymentDeclineError
      .or(this.cardNumberError)
      .or(this.expiryError)
      .or(this.cvcError);
    await expect(anyError.first()).toBeVisible({ timeout: 15000 });
  }
}