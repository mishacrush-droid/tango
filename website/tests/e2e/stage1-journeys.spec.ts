import { expect, test, type Cookie } from "@playwright/test";

let sharedSequestreUrl = "";
let sharedClientLinkPath = "";
let sandboxSessionCookies: Cookie[] = [];

test.describe.serial("Tango Launch E2E — Public Brand Parity, Isolated Sandbox & Full Séquestre Lifecycle", () => {
  test("Journey 01: Clean public brand site (zero demo banners), full 1:1 FR <-> EN route parity, robots.txt & sitemap.xml", async ({
    page,
    request,
  }) => {
    await page.goto("/");
    await expect(
      page.getByText(/Environnement de démonstration/i)
    ).toHaveCount(0);
    await expect(page.getByTestId("hero-join-pilot")).toBeVisible();
    await expect(page.getByTestId("hero-explore-demo")).toHaveAttribute(
      "href",
      "/sandbox"
    );

    // Switch FR -> EN across public routes
    await page.getByTestId("public-lang-switch").click();
    await page.waitForURL("**/en");
    await expect(
      page.getByText(/Demonstration environment/i)
    ).toHaveCount(0);

    // Verify new 1:1 English editorial, legal & sandbox routes
    for (const enRoute of [
      "/en/faq",
      "/en/resources",
      "/en/legal",
      "/en/privacy",
      "/en/cookies",
      "/en/sandbox",
      "/en/login",
    ]) {
      const resp = await page.goto(enRoute);
      expect(resp?.status()).toBe(200);
    }

    // Verify robots.txt and sitemap.xml
    const robotsRes = await request.get("/robots.txt");
    expect(robotsRes.status()).toBe(200);
    expect(await robotsRes.text()).toContain("Disallow: /app");

    const sitemapRes = await request.get("/sitemap.xml");
    expect(sitemapRes.status()).toBe(200);
    const sitemapXml = await sitemapRes.text();
    expect(sitemapXml).toContain("/en/faq");
    expect(sitemapXml).toContain("/mentions-legales");
    expect(sitemapXml).toContain("/cgu");
    expect(sitemapXml).toContain("/en/terms");
  });

  test("Journey 02: Official flat 4.9% HT fee calculator (min €9 HT/milestone, no free tier, uncapped)", async ({
    page,
  }) => {
    await page.goto("/tarifs");
    await expect(page.getByTestId("pricing-calculator")).toBeVisible();

    await page.getByTestId("preset-12k-acompte").click();
    await expect(page.getByTestId("calc-estimated-fee")).toContainText("588");
    await expect(page.getByTestId("calc-estimated-fee-ttc")).toContainText("705,60");
    await expect(page.getByTestId("calc-initial-principal")).toContainText(
      "3\u202f600"
    );

    await page.getByTestId("preset-min-300").click();
    await expect(page.getByTestId("calc-estimated-fee")).toContainText("18,00");

    await page.getByTestId("preset-1000-audit").click();
    await expect(page.getByTestId("calc-estimated-fee")).toContainText("49,00");

    await page.getByTestId("preset-60k-uncapped").click();
    await expect(page.getByTestId("calc-estimated-fee")).toContainText("2\u202f940");
  });

  test("Journey 03: Pilot cohort signup with explicit RGPD consent check", async ({
    page,
  }) => {
    await page.goto("/pilote");
    await page.getByTestId("pilot-fullname").fill("Camille Garnier");
    await page.getByTestId("pilot-email").fill("camille@atelier-garnier.fr");
    await page
      .getByTestId("pilot-project")
      .fill("Refonte identité visuelle 12 000 € avec acompte 30 %.");
    await page.getByTestId("pilot-consent").check();
    await page.getByTestId("pilot-submit-btn").click();

    await expect(page.getByTestId("pilot-signup-success")).toBeVisible();
  });

  test("Journey 04: Opt-In Interactive Sandbox (/sandbox) provisions isolated 24h Test Mode workspace", async ({
    page,
    context,
  }) => {
    await page.goto("/sandbox");
    await page.getByTestId("launch-sandbox-btn").click();
    await page.waitForURL("**/app");

    await expect(page.getByTestId("test-mode-workspace-bar")).toBeVisible();
    await expect(page.getByText(/Claire Moreau/i).first()).toBeVisible();

    await page.goto("/app/onboarding");
    await expect(page.getByText(/Studio Moreau/i).first()).toBeVisible();

    sandboxSessionCookies = await context.cookies();
    expect(sandboxSessionCookies.length).toBeGreaterThan(0);
  });

  test("Journey 05: Freelancer creates new Séquestre agreement in isolated Sandbox and generates secure guest client link", async ({
    page,
    context,
  }) => {
    await context.addCookies(sandboxSessionCookies);
    await page.goto("/app/sequestres/new");
    await page
      .getByTestId("seq-title-input")
      .fill("Mission E2E Golden & Lifecycle");
    await page.getByTestId("seq-funding-mode").selectOption("FULL_AMOUNT");
    await page.getByTestId("apply-single-milestone-btn").click();
    await page.getByTestId("create-sequestre-submit").click();

    await page.waitForURL(
      (url) =>
        url.pathname.startsWith("/app/sequestres/") &&
        !url.pathname.endsWith("/new")
    );
    sharedSequestreUrl = page.url();

    await page.getByTestId("send-client-link-btn").click();
    await expect(page.getByTestId("client-guest-link-value")).toBeVisible();
    sharedClientLinkPath =
      (await page.getByTestId("client-guest-link-value").textContent())?.trim() ??
      "";
    expect(sharedClientLinkPath).toBeTruthy();
  });

  test("Journey 06: Guest client reviews agreement v1 in Test Mode and records explicit versioned acceptance", async ({
    page,
  }) => {
    await page.goto(sharedClientLinkPath);
    await expect(page.getByTestId("test-mode-workspace-bar")).toBeVisible();
    await expect(page.getByTestId("client-version-badge")).toContainText("v1");
    await page.getByTestId("client-accept-checkbox").check();
    await page.getByTestId("client-accept-submit-btn").click();
    await expect(page.getByTestId("client-feedback-banner")).toBeVisible();
  });

  test("Journey 07: Material agreement revision after acceptance creates immutable v2 requiring re-acceptance", async ({
    page,
    context,
  }) => {
    await context.addCookies(sandboxSessionCookies);
    await page.goto(sharedSequestreUrl);
    await page.getByTestId("toggle-reversion-btn").click();
    await page
      .getByTestId("reversion-scope-input")
      .fill("Périmètre révisé Version 2 incluant les gabarits mobiles.");
    await page.getByTestId("reversion-submit-btn").click();
    await expect(page.getByTestId("sequestre-feedback-banner")).toContainText(
      "v2"
    );

    await page.goto(sharedClientLinkPath);
    await expect(page.getByTestId("client-version-badge")).toContainText("v2");
    await page.getByTestId("client-accept-checkbox").check();
    await page.getByTestId("client-accept-submit-btn").click();
    await expect(page.getByTestId("client-funding-section")).toBeVisible();
  });

  test("Journey 08: Test card decline, retry recovery, and idempotent webhook replay", async ({
    page,
  }) => {
    await page.goto(sharedClientLinkPath);
    await page.getByTestId("simulate-card-failure-btn").click();
    await expect(page.getByTestId("client-payment-row-FAILED")).toBeVisible();

    await page.getByTestId("simulate-card-success-btn").click();
    await expect(
      page.getByTestId("client-payment-row-SUCCEEDED")
    ).toBeVisible();

    await page.getByTestId("replay-last-webhook-btn").click();
    await expect(page.getByTestId("client-feedback-banner")).toContainText(
      "duplicateIgnored=true"
    );
  });

  test("Journey 09: Deliverable submission, client change request, resubmission, approval, and balanced ledger release", async ({
    page,
    context,
  }) => {
    await context.addCookies(sandboxSessionCookies);
    await page.goto(sharedSequestreUrl);
    await page.getByTestId("open-deliverable-form-1").click();
    await page.getByTestId("submit-deliverable-btn-1").click();
    await expect(page.getByTestId("sequestre-feedback-banner")).toBeVisible();

    // Client requests changes
    await page.goto(sharedClientLinkPath);
    await page
      .getByTestId("change-reason-input-1")
      .fill("Merci d'ajouter la variante monochrome SVG.");
    await page.getByTestId("request-changes-btn-1").click();
    await expect(page.getByTestId("client-ms-revision-reason-1")).toContainText(
      "monochrome"
    );

    // Freelancer resubmits deliverable
    await page.goto(sharedSequestreUrl);
    await page.getByTestId("open-deliverable-form-1").click();
    await page.getByTestId("submit-deliverable-btn-1").click();
    await expect(page.getByTestId("sequestre-feedback-banner")).toBeVisible();

    // Client approves -> release -> COMPLETED
    await page.goto(sharedClientLinkPath);
    await page.getByTestId("approve-milestone-btn-1").click();
    await expect(page.getByTestId("client-sequestre-status")).toContainText(
      "COMPLETED"
    );

    // Freelancer verifies balanced ledger postings
    await page.goto(sharedSequestreUrl);
    await expect(
      page.getByTestId("ledger-tx-FUNDING_CONFIRMED")
    ).toBeVisible();
    await expect(
      page.getByTestId("ledger-tx-MILESTONE_RELEASE_CONFIRMED")
    ).toBeVisible();
  });

  test("Journey 10: Proforma Test Mode invoice creation and RGPD JSON export", async ({
    page,
    context,
  }) => {
    await context.addCookies(sandboxSessionCookies);
    await page.goto(sharedSequestreUrl);
    await page.getByTestId("create-draft-invoice-btn").click();
    await expect(
      page.locator('[data-testid^="draft-invoice-row-"]').first()
    ).toBeVisible();

    await page.goto("/app/invoices");
    await expect(
      page.getByTestId("proforma-invoice-disclosure")
    ).toContainText("PROFORMA");

    await page.goto("/app/settings");
    await page.getByTestId("export-user-json-btn").click();
    await expect(page.getByTestId("export-json-preview")).toContainText(
      "Tango Sandbox (Mode Test)"
    );
  });

  test("Journey 11: Copilot Contract Radar immediate advisory view and Dunning Writer human gate", async ({
    page,
    context,
  }) => {
    await context.addCookies(sandboxSessionCookies);
    await page.goto(sharedSequestreUrl);
    await page.getByTestId("run-contract-radar-btn").click();
    await expect(page.getByTestId("contract-radar-results")).toBeVisible();
    await page.getByTestId("radar-feedback-useful").click();

    await page.getByTestId("generate-dunning-btn").click();
    await expect(page.getByTestId("dunning-draft-review-box")).toBeVisible();
    await page.getByTestId("dunning-reject-btn").click();
  });

  test("Journey 12: Invite-only /login gate, Sandbox /ops rejection, and Staff /auth/verify dispute resolution", async ({
    page,
    context,
    request,
  }) => {
    await page.goto("/s/invalid_or_expired_token_000000");
    await expect(page.getByTestId("invalid-client-token-box")).toBeVisible();

    // Uninvited visitor on /login is guided cleanly to /pilote or /sandbox (zero demo personas)
    await page.goto("/login");
    await expect(page.locator('[data-testid^="demo-signin-"]')).toHaveCount(0);
    await page
      .getByTestId("login-email-input")
      .fill("new.visitor@independent-studio.fr");
    await page.getByTestId("request-magic-link-btn").click();
    await expect(page.getByTestId("invite-only-notice-card")).toBeVisible();

    // Sandbox visitor is blocked from /ops
    await context.addCookies(sandboxSessionCookies);
    await page.goto("/ops");
    await page.waitForURL("**/login?ops=1");
    await expect(page.getByTestId("ops-auth-required-banner")).toBeVisible();

    // Authorized internal Staff signs in via magic link (/auth/verify?token=...)
    const authRes = await request.post("/api/auth", {
      headers: { "x-tango-test-harness": "1" },
      data: { action: "magic_link", email: "ops@tango-demo.local" },
    });
    const authJson = (await authRes.json()) as {
      ok: boolean;
      invited: boolean;
      testVerifyPath?: string;
    };
    expect(authJson.ok).toBe(true);
    expect(authJson.invited).toBe(true);
    expect(authJson.testVerifyPath).toBeTruthy();

    await page.goto(authJson.testVerifyPath!);
    await page.waitForURL("**/ops");
    await expect(page.getByTestId("ops-disputes-section")).toBeVisible();

    const resolveBtn = page
      .locator('[data-testid^="ops-resolve-dispute-btn-"]')
      .first();
    if (await resolveBtn.isVisible()) {
      await resolveBtn.click();
      await expect(page.getByTestId("ops-feedback-banner")).toBeVisible();
    }
  });
});
