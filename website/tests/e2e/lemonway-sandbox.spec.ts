import { expect, test } from "@playwright/test";

test.describe.serial("Tango Lemonway REST API v2 Sandbox — Full End-to-End Browser Journey", () => {
  test("Journey 16: Hosted Lemonway KYC/IBAN (Status 5) -> Hybrid Guest Card WebKit 3DS v2 -> Verified Return -> Deliverable Release & CHART_V2 Fee/VAT Ledger", async ({
    page,
  }) => {
    // 1. Provision isolated Sandbox workspace
    await page.goto("/sandbox");
    await page.getByTestId("launch-sandbox-btn").click();
    await page.waitForURL("**/app");

    // 2. Freelancer completes Hosted Lemonway Online Onboarding (KYC Level 2 + Masked Payout IBAN Status 5)
    await page.goto("/app/onboarding");
    await expect(page.getByTestId("lemonway-onboarding-card")).toBeVisible();
    await page.getByTestId("launch-lemonway-kyc-btn").click();

    await page.waitForURL("**/sandbox/lemonway-onboarding**");
    await expect(
      page.getByTestId("lemonway-onboarding-portal-page")
    ).toBeVisible();
    await page.getByTestId("lw-onboarding-approve-btn").click();

    await page.waitForURL("**/app/onboarding**");
    await expect(page.getByTestId("onb-psp-account-id")).toContainText(
      "LW_FRE_"
    );
    await expect(page.getByTestId("onb-masked-iban")).toContainText("FR76");

    // 3. Create a new Séquestre agreement and generate secure guest client link
    await page.goto("/app/sequestres/new");
    await page
      .getByTestId("seq-title-input")
      .fill("Mission E2E Lemonway Sandbox WebKit 3DS");
    await page.getByTestId("seq-amount-input").fill("2400");
    await page.getByTestId("seq-funding-mode").selectOption("FULL_AMOUNT");
    await page.getByTestId("apply-single-milestone-btn").click();
    await page.getByTestId("create-sequestre-submit").click();

    await page.waitForURL(
      (url) =>
        url.pathname.startsWith("/app/sequestres/") &&
        !url.pathname.endsWith("/new")
    );
    const sequestreUrl = page.url();

    await page.getByTestId("send-client-link-btn").click();
    await expect(page.getByTestId("client-guest-link-value")).toBeVisible();
    const clientLinkPath =
      (await page.getByTestId("client-guest-link-value").textContent())?.trim() ??
      "";
    expect(clientLinkPath).toBeTruthy();

    // 4. Guest client accepts agreement v1 and pays via Hosted Lemonway WebKit 3DS v2
    await page.goto(clientLinkPath);
    await page.getByTestId("client-accept-checkbox").check();
    await page.getByTestId("client-accept-submit-btn").click();

    await expect(
      page.getByTestId("lemonway-hybrid-funding-panel")
    ).toBeVisible();
    await page.getByTestId("lemonway-card-webkit-btn").click();

    await page.waitForURL("**/sandbox/lemonway-webkit**");
    await expect(
      page.getByTestId("lemonway-webkit-checkout-page")
    ).toBeVisible();
    await page.getByTestId("lw-webkit-pay-success-btn").click();

    // 5. Browser returns to /s/return/[nonce] showing verified SUCCEEDED settlement
    await page.waitForURL("**/s/return/**");
    await expect(page.getByTestId("hosted-return-ux-page")).toBeVisible();
    await expect(page.getByTestId("hosted-return-intent-status")).toContainText(
      "SUCCEEDED"
    );

    // 6. Freelancer submits deliverable; client approves milestone triggering Lemonway 2-leg P2P + SC Fee + MoneyOut
    await page.goto(sequestreUrl);
    await page.getByTestId("open-deliverable-form-1").click();
    await page.getByTestId("submit-deliverable-btn-1").click();
    await expect(page.getByTestId("sequestre-feedback-banner")).toBeVisible();

    await page.goto(clientLinkPath);
    await page.getByTestId("approve-milestone-btn-1").click();
    await expect(page.getByTestId("client-sequestre-status")).toContainText(
      "COMPLETED"
    );

    // 7. Verify balanced CHART_V2 multi-line ledger journals on freelancer detail view
    await page.goto(sequestreUrl);
    await expect(
      page.getByTestId("ledger-tx-FUNDING_CONFIRMED")
    ).toBeVisible();
    await expect(
      page.getByTestId("ledger-tx-MILESTONE_RELEASE_CONFIRMED")
    ).toBeVisible();
    await expect(
      page.getByText(/TANGO_FEE_REVENUE_HT/).first()
    ).toBeVisible();
    await expect(
      page.getByText(/Commission Tango Séquestre acquise/i).first()
    ).toBeVisible();
    await expect(
      page.getByText(/FR_VAT_COLLECTED_PAYABLE/).first()
    ).toBeVisible();
    await expect(
      page.getByText(/TVA collectée sur commission/i).first()
    ).toBeVisible();
  });
});
