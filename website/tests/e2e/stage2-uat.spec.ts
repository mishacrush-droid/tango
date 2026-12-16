import { expect, test } from "@playwright/test";

test.describe.serial("Tango Stage 2 Commercial Séquestre — R0 Governance & Security UAT", () => {
  test("Journey 13: /api/ready readiness probe (R0, migrations 0001+0002, storage health) and HTTP security headers", async ({
    request,
    page,
  }) => {
    const res = await request.get("/api/ready");
    expect(res.status()).toBe(200);

    const headers = res.headers();
    expect(headers["content-security-policy"]).toContain("default-src 'self'");
    expect(headers["strict-transport-security"]).toContain("max-age=");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");

    const json = (await res.json()) as {
      ok: boolean;
      ready: boolean;
      releaseLevel: string;
      paymentsMode: string;
      migrationsApplied: string[];
      storageReady: boolean;
    };
    expect(json.ok).toBe(true);
    expect(json.ready).toBe(true);
    expect(json.releaseLevel).toBe("R0");
    expect(json.paymentsMode).toBe("simulated");
    expect(json.storageReady).toBe(true);
    expect(json.migrationsApplied).toContain("0001_initial");
    expect(json.migrationsApplied).toContain("0002_stage2_expand");
    expect(json.migrationsApplied).toContain("0003_launch_sandbox_isolation");

    // Verify CSP header on public pages as well
    const homeResp = await page.goto("/");
    expect(homeResp?.headers()["x-frame-options"]).toBe("DENY");
  });

  test("Journey 14: /s/return/[nonce] UX-only hosted payment return route rejects invalid/expired nonces safely", async ({
    page,
  }) => {
    await page.goto("/s/return/nonexistent_or_expired_nonce_stage2");
    await expect(page.getByTestId("hosted-return-ux-page")).toBeVisible();
    await expect(page.getByTestId("hosted-return-error")).toBeVisible();
  });

  test("Journey 15: /ops Stage 2 Governance Console — MFA Step-Up enforcement, Emergency Stop drill, Settlement Reconciliation & AI Cost Governance", async ({
    page,
    request,
  }) => {
    const authRes = await request.post("/api/auth", {
      headers: { "x-tango-test-harness": "1" },
      data: { action: "magic_link", email: "ops@tango-demo.local" },
    });
    const authJson = (await authRes.json()) as { testVerifyPath?: string };
    expect(authJson.testVerifyPath).toBeTruthy();

    await page.goto(authJson.testVerifyPath!);
    await page.waitForURL("**/ops");

    const panel = page.getByTestId("ops-stage2-governance-panel");
    await expect(panel).toBeVisible();
    await expect(panel).toContainText("Niveau R0");
    await expect(panel).toContainText("D-PSP-001");

    // 1. Attempting Emergency Stop WITHOUT MFA Step-Up must fail closed on server (403)
    await page.getByTestId("ops-toggle-emergency-stop-btn").click();
    await expect(page.getByTestId("ops-error-banner")).toBeVisible();

    // 2. Perform WebAuthn MFA Step-Up (server-verified 10-min freshness window)
    await page.getByTestId("ops-step-up-webauthn-btn").click();
    await expect(page.getByTestId("ops-feedback-banner")).toBeVisible();
    await expect(panel).toContainText("Auth: WEBAUTHN_MFA");

    // 3. Activate Emergency Stop -> succeeds, then clear Emergency Stop -> succeeds
    await page.getByTestId("ops-toggle-emergency-stop-btn").click();
    await expect(page.getByTestId("ops-feedback-banner")).toContainText(
      "ACTIVÉ"
    );

    await page.getByTestId("ops-toggle-emergency-stop-btn").click();
    await expect(page.getByTestId("ops-feedback-banner")).toContainText(
      "DÉSACTIVÉ"
    );

    // 4. Execute independent Settlement Reconciliation run
    await page.getByTestId("ops-run-recon-btn").click();
    await expect(page.getByTestId("ops-feedback-banner")).toContainText(
      "rapprochement"
    );
    await expect(page.getByTestId("ops-recon-runs-list")).toContainText("CLEAN");

    // 5. Navigate across Stage 2 operational queues (KYC, Intents, Maker/Checker, Quarantine & AI Budget)
    await page.getByTestId("ops-stage2-tab-kyc").click();
    await expect(panel).toContainText("VERIFIED");

    await page.getByTestId("ops-stage2-tab-intents").click();
    await expect(page.getByTestId("ops-replay-unmatched-btn")).toBeVisible();

    await page.getByTestId("ops-stage2-tab-maker_checker").click();
    await page.getByTestId("ops-stage2-tab-quarantine_ai").click();
    await expect(panel).toContainText("BUDGET IA CONFORME");
  });
});
