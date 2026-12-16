import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { getConfig, getWorkspaceRoot } from "@tango/config";
import { BUNDLED_SAMPLE_CONTRACTS } from "@tango/ai";
import {
  AuthorizationError,
  BUNDLED_SCHEMA_MIGRATIONS,
  createDatabaseConnection,
  resetAndSeedDemoDatabase,
  TangoApplicationService,
  users,
} from "@tango/db";

function collectSourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "ops" || entry.name === "node_modules" || entry.name === ".next") {
        continue;
      }
      collectSourceFiles(full, out);
    } else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) {
      if (entry.name === "OpsConsoleClient.tsx") {
        continue;
      }
      out.push(full);
    }
  }
  return out;
}

function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
}

describe("Launch Readiness Gate — Zero Demo Jargon, Sandbox Tenant Isolation & Invite-Only Auth", () => {
  it("1. enforces zero Stage 1 / R0 / Demonstration environment / D-* leakage across all customer-facing web & UI sources", () => {
    const root = getWorkspaceRoot();
    const webSrcDir = path.join(root, "apps", "web", "src");
    const uiSrcFile = path.join(root, "packages", "ui", "src", "index.tsx");
    const filesToScan = [...collectSourceFiles(webSrcDir), uiSrcFile];

    const forbiddenPatterns: ReadonlyArray<{ label: string; regex: RegExp }> = [
      { label: "Stage 1", regex: /(\bStage\s+1\b|tango-stage1)/i },
      { label: "Stage 2", regex: /(\bStage\s+2\b|tango-stage2)/i },
      { label: "Stage 3", regex: /\bStage\s+3\b/i },
      { label: "Niveau R0 / RELEASE R0", regex: /\b(Niveau\s+R0|RELEASE\s+R0|R0\s*·)\b/i },
      { label: "Preflight gate ID (D-*-001)", regex: /\bD-[A-Z]+-001\b/ },
      { label: "BLOCKED_DECISION", regex: /\bBLOCKED_DECISION\b/ },
      {
        label: "Environnement de démonstration",
        regex: /Environnement de d[ée]monstration/i,
      },
      {
        label: "Demonstration environment",
        regex: /Demonstration environment/i,
      },
      { label: "Bracketed legal placeholder", regex: /\[À compléter\]/i },
      { label: "FEE_COLLECTION_ENABLED", regex: /\bFEE_COLLECTION_ENABLED\b/ },
    ];

    const violations: string[] = [];

    for (const filePath of filesToScan) {
      // Skip internal readiness/health JSON probes that inspect server config keys
      if (
        filePath.endsWith(path.join("api", "ready", "route.ts")) ||
        filePath.endsWith(path.join("api", "health", "route.ts")) ||
        filePath.endsWith(path.join("lib", "server.ts"))
      ) {
        continue;
      }
      const code = stripComments(fs.readFileSync(filePath, "utf8"));
      for (const rule of forbiddenPatterns) {
        if (rule.regex.test(code)) {
          violations.push(
            `${path.relative(root, filePath)} matched forbidden launch leak: ${rule.label}`
          );
        }
      }
    }

    for (const sample of BUNDLED_SAMPLE_CONTRACTS) {
      expect(sample.content).not.toMatch(/Stage\s*1/i);
    }

    expect(violations).toEqual([]);
  });

  it("2. isolates concurrent per-visitor 24h Sandbox tenants, scopes Sandbox resets, and purges expired sandboxes safely", async () => {
    const db = await createDatabaseConnection("memory://");
    await resetAndSeedDemoDatabase(db);
    const svc = new TangoApplicationService(db);

    const visitorA = await svc.provisionIsolatedSandboxWorkspace({ locale: "fr" });
    const visitorB = await svc.provisionIsolatedSandboxWorkspace({ locale: "en" });

    expect(visitorA.user.id).not.toBe(visitorB.user.id);
    expect(visitorA.user.isSandbox).toBe(true);
    expect(visitorB.user.isSandbox).toBe(true);
    expect(visitorA.flagshipSequestreId).not.toBe(visitorB.flagshipSequestreId);
    expect(visitorA.flagshipClientToken).not.toBe(visitorB.flagshipClientToken);

    // Cross-visitor read must fail closed
    await expect(
      svc.getSequestreDetailForFreelancer({
        sequestreId: visitorA.flagshipSequestreId,
        freelancerId: visitorB.user.id,
      })
    ).rejects.toBeInstanceOf(AuthorizationError);

    // Visitor A creates a custom agreement
    const detailA = await svc.getSequestreDetailForFreelancer({
      sequestreId: visitorA.flagshipSequestreId,
      freelancerId: visitorA.user.id,
    });
    const customSeqA = await svc.createSequestre({
      freelancerId: visitorA.user.id,
      clientId: detailA.sequestre.clientId,
      title: "Mission Privée Visiteur A",
      description: "Test isolation multi-visiteur",
      deliverableScope: "Audit complet",
      totalAmountCents: 300_000,
      fundingMode: "FULL_AMOUNT",
      feeBearer: "FREELANCER",
      milestones: [
        {
          label: "Jalon unique",
          description: "Livraison",
          amountCents: 300_000,
          dueRule: "J+7",
          dueDate: "2027-02-01",
          acceptanceCriteria: ["Livrable validé"],
        },
      ],
    });

    // Visitor B resets THEIR Sandbox -> Visitor A's custom agreement must remain intact!
    await svc.resetIsolatedSandboxWorkspace(visitorB.user.id);

    const verifyCustomA = await svc.getSequestreDetailForFreelancer({
      sequestreId: customSeqA.sequestreId,
      freelancerId: visitorA.user.id,
    });
    expect(verifyCustomA.sequestre.title).toBe("Mission Privée Visiteur A");

    // Expire Visitor B's sandbox and verify session rejection + purge cleanup
    await db
      .update(users)
      .set({ sandboxExpiresAt: new Date(Date.now() - 60_000) })
      .where(eq(users.id, visitorB.user.id));

    const expiredSessionLookup = await svc.getUserBySessionToken(
      visitorB.rawSessionToken
    );
    expect(expiredSessionLookup).toBeNull();

    const purgedCount = await svc.purgeExpiredSandboxWorkspaces();
    expect(purgedCount).toBe(1);

    // Visitor A remains active
    const activeSessionA = await svc.getUserBySessionToken(
      visitorA.rawSessionToken
    );
    expect(activeSessionA?.id).toBe(visitorA.user.id);
  });

  it("3. enforces invite-only /login magic links and dispatches applicant + founder alert emails on /pilote signup", async () => {
    const db = await createDatabaseConnection("memory://");
    await resetAndSeedDemoDatabase(db);
    const svc = new TangoApplicationService(db);

    // Uninvited visitor cannot auto-create an account when enforceInviteAllowlist is true
    const uninvited = await svc.requestMagicLink({
      email: "uninvited.visitor@studio-externe.fr",
      enforceInviteAllowlist: true,
      locale: "fr",
    });
    expect(uninvited.invited).toBe(false);
    expect(uninvited.rawToken).toBe("");

    // Authorized internal OPS staff receives clean magic link containing /auth/verify?token=...
    const staffLogin = await svc.requestMagicLink({
      email: "ops@tango-demo.local",
      enforceInviteAllowlist: true,
      locale: "fr",
    });
    expect(staffLogin.invited).toBe(true);
    expect(staffLogin.rawToken).toContain("mlk_");

    const sentEmailsBeforePilot = svc.mailCatcher.getSentEmails();
    const magicEmail = sentEmailsBeforePilot.find(
      (m) => m.category === "MAGIC_LINK" && m.toEmail === "ops@tango-demo.local"
    );
    expect(magicEmail).toBeDefined();
    expect(magicEmail?.subject).not.toMatch(/Stage\s*1/i);
    expect(magicEmail?.bodyText).toContain("/auth/verify?token=");

    // Pilot signup dispatches both PILOT_CONFIRMATION and PILOT_LEAD_ALERT
    const pilotRes = await svc.createPilotSignup({
      fullName: "Élodie Laurent",
      email: "elodie@atelier-laurent.fr",
      activitySector: "Design & Direction artistique",
      annualBillingBand: "80k€ – 150k€ / an",
      intendedProjectSummary: "Identité de marque 15 000 € en 3 jalons.",
      consentGiven: true,
      acquisitionSource: "pilot-page",
      locale: "fr",
    });
    expect(pilotRes.signupId).toBeTruthy();

    const allEmails = svc.mailCatcher.getSentEmails();
    expect(
      allEmails.some(
        (m) =>
          m.category === "PILOT_CONFIRMATION" &&
          m.toEmail === "elodie@atelier-laurent.fr"
      )
    ).toBe(true);
    expect(
      allEmails.some((m) => m.category === "PILOT_LEAD_ALERT")
    ).toBe(true);
  });

  it("4. keeps bundled serverless SQL migrations byte-identical to migrations/*.sql and defaults Vercel serverless paths to /tmp", () => {
    const root = getWorkspaceRoot();
    const migrationsDir = path.join(root, "packages", "db", "src", "migrations");
    const diskFiles = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith(".sql"))
      .sort((a, b) => a.localeCompare(b));

    expect(BUNDLED_SCHEMA_MIGRATIONS.map((m) => m.filename)).toEqual(diskFiles);
    for (const entry of BUNDLED_SCHEMA_MIGRATIONS) {
      const diskSql = fs.readFileSync(
        path.join(migrationsDir, entry.filename),
        "utf8"
      );
      expect(entry.sql).toBe(diskSql);
    }

    const vercelCfg = getConfig({
      VERCEL: "1",
      VERCEL_PROJECT_PRODUCTION_URL: "website-mks-projects-f8cd0e06.vercel.app",
    });
    expect(vercelCfg.DATABASE_URL).toBe("pglite:///tmp/tango-pglite");
    expect(vercelCfg.STORAGE_LOCAL_DIR).toBe("/tmp/tango-storage");
    expect(vercelCfg.APP_URL).toBe(
      "https://website-mks-projects-f8cd0e06.vercel.app"
    );
  });
});
