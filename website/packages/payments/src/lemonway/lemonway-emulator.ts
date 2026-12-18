import crypto from "node:crypto";
import { signWebhookWithKeyId } from "../stage2-contracts";
import { maskIbanForDisplay } from "./lemonway-payment-adapter";
import {
  LEMONWAY_ACCOUNT_STATUS,
  LEMONWAY_DIRECTKIT_TX_STATUS,
  LEMONWAY_IBAN_STATUS,
  LEMONWAY_NOTIF_CATEGORY,
  type LemonwayAccount,
  type LemonwayMoneyInTransaction,
  type LemonwayMoneyOutTransaction,
  type LemonwayP2pTransaction,
  type LemonwayPayoutIban,
  type LemonwayRefundTransaction,
  type LemonwayV2WebhookPayload,
  type LemonwayVirtualIbanResponse,
} from "./lemonway-types";

export interface LemonwayEmulatorStorage {
  getRecord<T>(key: string): Promise<T | null>;
  setRecord<T>(key: string, kind: string, value: T): Promise<void>;
  listByKind<T>(kind: string): Promise<T[]>;
}

export class InMemoryLemonwayEmulatorStorage implements LemonwayEmulatorStorage {
  private readonly records = new Map<string, { kind: string; json: string }>();

  async getRecord<T>(key: string): Promise<T | null> {
    const found = this.records.get(key);
    if (!found) return null;
    return JSON.parse(found.json) as T;
  }

  async setRecord<T>(key: string, kind: string, value: T): Promise<void> {
    this.records.set(key, { kind, json: JSON.stringify(value) });
  }

  async listByKind<T>(kind: string): Promise<T[]> {
    const out: T[] = [];
    for (const item of this.records.values()) {
      if (item.kind === kind) {
        out.push(JSON.parse(item.json) as T);
      }
    }
    return out;
  }
}

export interface EmulatedWebKitSessionRecord {
  webKitToken: string;
  transactionId: number;
  accountId: string;
  totalAmountCents: number;
  comment: string;
  returnUrl: string;
  cancelUrl: string;
  errorUrl: string;
  status: "WAITING_3DS" | "SUCCEEDED" | "DECLINED" | "CANCELLED";
  createdAtIso: string;
}

export interface EmulatedOnboardingRecord {
  onboardingId: string;
  accountId: string;
  email: string;
  companyName: string;
  siret: string;
  returnUrl: string;
  status: "CREATED" | "IN_PROGRESS" | "VERIFIED" | "REJECTED";
  createdAtIso: string;
}

export interface EmulatedSignedLemonwayWebhook {
  rawBody: string;
  signatureHeader: string;
  payload: LemonwayV2WebhookPayload;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
    },
  });
}

function deriveDeterministicNumericId(seed: string, base: number): number {
  const hex = crypto.createHash("sha256").update(seed).digest("hex").slice(0, 7);
  return base + (Number.parseInt(hex, 16) % 8_000_000);
}

function deriveSyntheticFrenchVirtualIban(accountId: string): string {
  const digitsHash = crypto
    .createHash("sha256")
    .update(`lw-viban:${accountId}`)
    .digest("hex")
    .replace(/[a-f]/gi, (ch) => String(ch.charCodeAt(0) % 10));
  // CIB 16568 = Lemonway SA official ACPR bank/payment institution code
  const branchAndAccount = digitsHash.slice(0, 16).padEnd(16, "0");
  const checkKey = digitsHash.slice(16, 18).padEnd(2, "7");
  return `FR7616568${branchAndAccount}${checkKey}`;
}

export class LemonwayV2EmulatorEngine {
  constructor(
    public readonly storage: LemonwayEmulatorStorage,
    private readonly options: {
      appUrl?: string;
      expectedBasicApiKey?: string;
      merchantScAccountId?: string;
    } = {}
  ) {}

  private get appUrl(): string {
    return (this.options.appUrl ?? "http://localhost:3000").replace(/\/+$/, "");
  }

  private get merchantScAccountId(): string {
    return this.options.merchantScAccountId ?? "SC";
  }

  private async ensureMerchantScWallet(): Promise<LemonwayAccount> {
    const key = `acct:${this.merchantScAccountId}`;
    const existing = await this.storage.getRecord<LemonwayAccount>(key);
    if (existing) return existing;
    const sc: LemonwayAccount = {
      id: this.merchantScAccountId,
      internalId: 1000,
      email: "finance-sc@tangopay.fr",
      status: LEMONWAY_ACCOUNT_STATUS.KYC_2_VERIFIED,
      accountType: 1,
      isBlocked: false,
      balance: 0,
      companyName: "Tango SAS — Compte Commission Marchand (SC)",
      siret: "00000000000000",
    };
    await this.storage.setRecord(key, "account", sc);
    return sc;
  }

  async ensureVerifiedBeneficiaryWithPayoutIban(params: {
    accountId: string;
    email: string;
    companyName: string;
    siret: string;
    maskedIban?: string;
  }): Promise<{ account: LemonwayAccount; iban: LemonwayPayoutIban }> {
    let account = await this.storage.getRecord<LemonwayAccount>(
      `acct:${params.accountId}`
    );
    if (!account) {
      account = {
        id: params.accountId,
        internalId: deriveDeterministicNumericId(params.accountId, 200_000),
        email: params.email,
        status: LEMONWAY_ACCOUNT_STATUS.KYC_2_VERIFIED,
        accountType: 1,
        isBlocked: false,
        balance: 0,
        companyName: params.companyName,
        siret: params.siret,
      };
      await this.storage.setRecord(`acct:${params.accountId}`, "account", account);
    } else if (account.status !== LEMONWAY_ACCOUNT_STATUS.KYC_2_VERIFIED) {
      account = {
        ...account,
        status: LEMONWAY_ACCOUNT_STATUS.KYC_2_VERIFIED,
        isBlocked: false,
      };
      await this.storage.setRecord(`acct:${params.accountId}`, "account", account);
    }

    const existingIbans =
      (await this.storage.getRecord<LemonwayPayoutIban[]>(
        `ibans:${params.accountId}`
      )) ?? [];
    const active = existingIbans.find(
      (i) => i.status === LEMONWAY_IBAN_STATUS.ACTIVATED_FOR_PAYOUT
    );
    if (active) {
      return { account, iban: active };
    }

    const iban: LemonwayPayoutIban = {
      id: deriveDeterministicNumericId(`iban:${params.accountId}`, 500_000),
      status: LEMONWAY_IBAN_STATUS.ACTIVATED_FOR_PAYOUT,
      iban: params.maskedIban ?? "FR76 •••• •••• •••• 0189",
      bic: "BNPAFRPPXXX",
      holder: params.companyName || params.email,
      comment: "IBAN SEPA vérifié Lemonway Sandbox (Statut 5)",
    };
    await this.storage.setRecord(`ibans:${params.accountId}`, "ibans", [
      iban,
      ...existingIbans,
    ]);
    return { account, iban };
  }

  /**
   * 1:1 HTTP Fetch handler implementing Lemonway OAuth 2.0 + DirectKit REST API v2.
   * Can be passed directly as `fetchImpl` to `LemonwayRestV2Client` OR mounted in a
   * Next.js `/api/lemonway-emulator/[...slug]` route handler.
   */
  async handleFetch(inputUrl: string, init?: RequestInit): Promise<Response> {
    const parsedUrl = new URL(inputUrl, "http://localhost");
    const method = (init?.method ?? "GET").toUpperCase();
    const headers = new Headers(init?.headers);
    const pathname = parsedUrl.pathname.replace(/^\/api\/lemonway-emulator/, "");

    // 1. OAuth 2.0 Client Credentials Endpoint
    if (pathname.endsWith("/oauth/api/v1/oauth/token") && method === "POST") {
      const authHeader = headers.get("authorization") ?? "";
      if (!authHeader.startsWith("Basic ")) {
        return jsonResponse(
          { error: "invalid_client", error_description: "Missing Basic API key" },
          401
        );
      }
      const suppliedKey = authHeader.slice("Basic ".length).trim();
      if (
        this.options.expectedBasicApiKey &&
        suppliedKey !== this.options.expectedBasicApiKey
      ) {
        return jsonResponse(
          { error: "invalid_client", error_description: "Invalid Basic API key" },
          401
        );
      }
      const token = `lw_sbx_bearer_${crypto.randomBytes(16).toString("hex")}`;
      await this.storage.setRecord(`oauth:${token}`, "oauth_token", {
        token,
        issuedAtMs: Date.now(),
      });
      return jsonResponse({
        access_token: token,
        token_type: "Bearer",
        expires_in: 5_184_000,
      });
    }

    // 2. DirectKit REST API v2 Bearer + PSU-IP-Address Enforcement
    const v2Marker = "/directkitrest/v2";
    const markerIdx = pathname.indexOf(v2Marker);
    if (markerIdx === -1) {
      return jsonResponse({ error: `Unknown Lemonway route: ${pathname}` }, 404);
    }

    const bearerHeader = headers.get("authorization") ?? "";
    if (!bearerHeader.startsWith("Bearer ")) {
      return jsonResponse({ error: "Missing OAuth 2.0 Bearer token" }, 401);
    }
    const bearerToken = bearerHeader.slice("Bearer ".length).trim();
    const storedToken = await this.storage.getRecord<{ token: string }>(
      `oauth:${bearerToken}`
    );
    if (!storedToken) {
      return jsonResponse({ error: "Expired or unknown Bearer token" }, 401);
    }

    const psuIp = headers.get("psu-ip-address") ?? "";
    if (!psuIp.trim()) {
      return jsonResponse(
        { error: "Missing mandatory Lemonway v2 header: PSU-IP-Address" },
        400
      );
    }

    await this.ensureMerchantScWallet();

    const subPath = pathname.slice(markerIdx + v2Marker.length) || "/";
    const rawBodyText =
      typeof init?.body === "string"
        ? init.body
        : init?.body
          ? String(init.body)
          : "";
    const bodyJson: Record<string, unknown> = rawBodyText
      ? (JSON.parse(rawBodyText) as Record<string, unknown>)
      : {};

    // POST /accounts/individual
    if (subPath === "/accounts/individual" && method === "POST") {
      const accountId = String(bodyJson.accountId ?? "");
      if (!accountId) {
        return jsonResponse({ error: "accountId is required" }, 400);
      }
      const existing = await this.storage.getRecord<LemonwayAccount>(
        `acct:${accountId}`
      );
      if (existing) {
        return jsonResponse({ account: existing });
      }
      const payerOrBeneficiary = Number(bodyJson.payerOrBeneficiary ?? 1);
      const account: LemonwayAccount = {
        id: accountId,
        internalId: deriveDeterministicNumericId(accountId, 100_000),
        email: String(bodyJson.email ?? ""),
        status:
          payerOrBeneficiary === 1
            ? LEMONWAY_ACCOUNT_STATUS.KYC_2_VERIFIED
            : LEMONWAY_ACCOUNT_STATUS.REGISTERED_INCOMPLETE,
        accountType: 0,
        isBlocked: false,
        balance: 0,
      };
      await this.storage.setRecord(`acct:${accountId}`, "account", account);
      return jsonResponse({ account }, 201);
    }

    // POST /accounts/legal
    if (subPath === "/accounts/legal" && method === "POST") {
      const accountId = String(bodyJson.accountId ?? "");
      if (!accountId) {
        return jsonResponse({ error: "accountId is required" }, 400);
      }
      const existing = await this.storage.getRecord<LemonwayAccount>(
        `acct:${accountId}`
      );
      if (existing) {
        return jsonResponse({ account: existing });
      }
      const company = (bodyJson.company as Record<string, unknown> | undefined) ?? {};
      const account: LemonwayAccount = {
        id: accountId,
        internalId: deriveDeterministicNumericId(accountId, 200_000),
        email: String(bodyJson.email ?? ""),
        status: LEMONWAY_ACCOUNT_STATUS.REGISTERED_INCOMPLETE,
        accountType: 1,
        isBlocked: false,
        balance: 0,
        companyName: String(company.name ?? ""),
        siret: String(company.identificationNumber ?? ""),
      };
      await this.storage.setRecord(`acct:${accountId}`, "account", account);
      return jsonResponse({ account }, 201);
    }

    // GET /accounts/{accountId}
    const accountMatch = /^\/accounts\/([^/]+)$/.exec(subPath);
    if (accountMatch?.[1] && method === "GET") {
      const accountId = decodeURIComponent(accountMatch[1]);
      const account = await this.storage.getRecord<LemonwayAccount>(
        `acct:${accountId}`
      );
      if (!account) {
        return jsonResponse({ error: `Account ${accountId} not found` }, 404);
      }
      return jsonResponse({ account });
    }

    // POST /onboardings/company or /onboardings/individual (for micro-entrepreneur / EI)
    if (
      (subPath === "/onboardings/company" ||
        subPath === "/onboardings/individual") &&
      method === "POST"
    ) {
      const accountId = String(bodyJson.accountId ?? "");
      const redirectUrls =
        (bodyJson.redirectUrls as Record<string, unknown> | undefined) ?? {};
      const returnUrl = String(
        redirectUrls.returnUrl ?? `${this.appUrl}/app/onboarding`
      );
      const onboardingId = `lw_onb_${crypto.randomBytes(10).toString("hex")}`;
      const record: EmulatedOnboardingRecord = {
        onboardingId,
        accountId,
        email: String(bodyJson.email ?? ""),
        companyName: String(
          bodyJson.companyName ?? bodyJson.displayName ?? ""
        ),
        siret: String(bodyJson.identificationNumber ?? ""),
        returnUrl,
        status: "IN_PROGRESS",
        createdAtIso: new Date().toISOString(),
      };
      await this.storage.setRecord(
        `onboarding:${onboardingId}`,
        "onboarding",
        record
      );
      const onboardingUrl = `/sandbox/lemonway-onboarding?onboardingId=${encodeURIComponent(
        onboardingId
      )}`;
      return jsonResponse({
        onboardingId,
        onboardingUrl,
        resumeUrl: onboardingUrl,
        accountId,
        status: "IN_PROGRESS",
      });
    }

    // POST /moneyins/card/webinit
    if (subPath === "/moneyins/card/webinit" && method === "POST") {
      const accountId = String(bodyJson.accountId ?? "");
      const totalAmount = Number(bodyJson.totalAmount ?? 0);
      const comment = String(bodyJson.comment ?? "");
      if (!accountId || !Number.isInteger(totalAmount) || totalAmount <= 0) {
        return jsonResponse(
          { error: "accountId and positive integer-cent totalAmount required" },
          400
        );
      }
      const transactionId = deriveDeterministicNumericId(
        `webinit:${accountId}:${comment}:${Date.now()}:${crypto.randomUUID()}`,
        9_000_000
      );
      const webKitToken = `lw_wkt_${crypto.randomBytes(12).toString("hex")}`;
      const nowEpochSec = Math.floor(Date.now() / 1000);

      const tx: LemonwayMoneyInTransaction = {
        id: transactionId,
        method: 0,
        status: LEMONWAY_DIRECTKIT_TX_STATUS.WAITING_FINALIZATION_OR_3DS,
        accountId,
        creditAmount: totalAmount,
        commissionAmount: Number(bodyJson.commissionAmount ?? 0),
        pspFeeCents: 0,
        comment,
        webKitToken,
        errorCode: null,
        errorMessage: null,
        date: nowEpochSec,
      };
      await this.storage.setRecord(`moneyin:${transactionId}`, "moneyin", tx);

      const session: EmulatedWebKitSessionRecord = {
        webKitToken,
        transactionId,
        accountId,
        totalAmountCents: totalAmount,
        comment,
        returnUrl: String(bodyJson.returnUrl ?? this.appUrl),
        cancelUrl: String(bodyJson.cancelUrl ?? this.appUrl),
        errorUrl: String(bodyJson.errorUrl ?? this.appUrl),
        status: "WAITING_3DS",
        createdAtIso: new Date().toISOString(),
      };
      await this.storage.setRecord(
        `webkit:${webKitToken}`,
        "webkit_session",
        session
      );

      return jsonResponse({
        webKitToken,
        transactionId,
        accountId,
        totalAmount,
      });
    }

    // POST /moneyins/bankwire/iban/create
    if (subPath === "/moneyins/bankwire/iban/create" && method === "POST") {
      const wallet = String(bodyJson.wallet ?? "");
      if (!wallet) {
        return jsonResponse({ error: "wallet accountId is required" }, 400);
      }
      const existing = await this.storage.getRecord<LemonwayVirtualIbanResponse>(
        `viban:${wallet}`
      );
      if (existing) {
        return jsonResponse(existing);
      }
      const viban: LemonwayVirtualIbanResponse = {
        id: deriveDeterministicNumericId(`viban:${wallet}`, 700_000),
        iban: deriveSyntheticFrenchVirtualIban(wallet),
        bic: "LEMWFR21XXX",
        holder: `Lemonway — Cantonnement Tango (${wallet})`,
        domiciliation:
          "Lemonway SA — Établissement de Paiement Agréé ACPR (CIB 16568)",
        status: LEMONWAY_IBAN_STATUS.ACTIVATED_FOR_PAYOUT,
        wallet,
        reconciliationCode: `TANGO-${wallet}`,
      };
      await this.storage.setRecord(`viban:${wallet}`, "viban", viban);
      return jsonResponse(viban);
    }

    // GET /moneyins
    if (subPath === "/moneyins" && method === "GET") {
      const txIdFilter = parsedUrl.searchParams.get("transactionId");
      const commentFilter = parsedUrl.searchParams.get("transactionComment");
      const accountFilter = parsedUrl.searchParams.get("accountId");

      let all = await this.storage.listByKind<LemonwayMoneyInTransaction>(
        "moneyin"
      );
      if (txIdFilter) {
        all = all.filter((t) => String(t.id) === txIdFilter);
      }
      if (accountFilter) {
        all = all.filter((t) => t.accountId === accountFilter);
      }
      if (commentFilter) {
        all = all.filter((t) => t.comment.includes(commentFilter));
      }
      all.sort((a, b) => b.date - a.date || b.id - a.id);

      return jsonResponse({
        transactions: {
          value: all,
        },
      });
    }

    // PUT /moneyins/{transactionId}/refund or PUT /refundcreate/{transactionId}
    const refundMatch =
      /^\/moneyins\/(\d+)\/refund$/.exec(subPath) ??
      /^\/refundcreate\/(\d+)$/.exec(subPath);
    if (refundMatch?.[1] && method === "PUT") {
      const origTxId = Number.parseInt(refundMatch[1], 10);
      const amountToRefund = Number(bodyJson.amountToRefund ?? 0);
      const comment = String(bodyJson.comment ?? "");
      const origTx = await this.storage.getRecord<LemonwayMoneyInTransaction>(
        `moneyin:${origTxId}`
      );
      if (!origTx) {
        return jsonResponse(
          { error: `Original Money-In ${origTxId} not found` },
          404
        );
      }
      if (
        !Number.isInteger(amountToRefund) ||
        amountToRefund <= 0 ||
        amountToRefund > origTx.creditAmount
      ) {
        return jsonResponse(
          { error: "Invalid refund amount against original Money-In" },
          400
        );
      }
      const escrowAccount = await this.storage.getRecord<LemonwayAccount>(
        `acct:${origTx.accountId}`
      );
      if (!escrowAccount || escrowAccount.balance < amountToRefund) {
        return jsonResponse(
          {
            error: `Insufficient segregated wallet balance (${escrowAccount?.balance ?? 0}) for refund (${amountToRefund})`,
          },
          422
        );
      }

      const updatedEscrow: LemonwayAccount = {
        ...escrowAccount,
        balance: escrowAccount.balance - amountToRefund,
      };
      await this.storage.setRecord(
        `acct:${origTx.accountId}`,
        "account",
        updatedEscrow
      );

      const refundId = deriveDeterministicNumericId(
        `refund:${origTxId}:${comment}:${Date.now()}`,
        9_800_000
      );
      const refundTx: LemonwayRefundTransaction = {
        id: refundId,
        status: LEMONWAY_DIRECTKIT_TX_STATUS.SUCCEEDED,
        accountId: origTx.accountId,
        debitAmount: amountToRefund,
        linkedTransactionId: origTxId,
        comment,
        errorCode: null,
        errorMessage: null,
        date: Math.floor(Date.now() / 1000),
      };
      await this.storage.setRecord(`refund:${refundId}`, "refund", refundTx);
      return jsonResponse({ transaction: refundTx });
    }

    // GET /refunds
    if (subPath === "/refunds" && method === "GET") {
      const txIdFilter = parsedUrl.searchParams.get("transactionId");
      const commentFilter = parsedUrl.searchParams.get("transactionComment");
      const accountFilter = parsedUrl.searchParams.get("accountId");

      let all = await this.storage.listByKind<LemonwayRefundTransaction>("refund");
      if (txIdFilter) {
        all = all.filter((t) => String(t.id) === txIdFilter);
      }
      if (accountFilter) {
        all = all.filter((t) => t.accountId === accountFilter);
      }
      if (commentFilter) {
        all = all.filter((t) => t.comment.includes(commentFilter));
      }
      all.sort((a, b) => b.date - a.date || b.id - a.id);
      return jsonResponse({ transactions: { value: all } });
    }

    // GET /p2p
    if (subPath === "/p2p" && method === "GET") {
      const txIdFilter = parsedUrl.searchParams.get("transactionId");
      const commentFilter = parsedUrl.searchParams.get("transactionComment");
      const accountFilter = parsedUrl.searchParams.get("accountId");

      let all = await this.storage.listByKind<LemonwayP2pTransaction>("p2p");
      if (txIdFilter) {
        all = all.filter((t) => String(t.id) === txIdFilter);
      }
      if (accountFilter) {
        all = all.filter(
          (t) =>
            t.debitAccountId === accountFilter ||
            t.creditAccountId === accountFilter
        );
      }
      if (commentFilter) {
        all = all.filter((t) => t.comment.includes(commentFilter));
      }
      all.sort((a, b) => b.date - a.date || b.id - a.id);
      return jsonResponse({ transactions: { value: all } });
    }

    // POST /p2p
    if (subPath === "/p2p" && method === "POST") {
      const debitAccountId = String(bodyJson.debitAccountId ?? "");
      const creditAccountId = String(bodyJson.creditAccountId ?? "");
      const amount = Number(bodyJson.amount ?? 0);
      const comment = String(bodyJson.comment ?? "");

      if (
        !debitAccountId ||
        !creditAccountId ||
        debitAccountId === creditAccountId ||
        !Number.isInteger(amount) ||
        amount <= 0
      ) {
        return jsonResponse({ error: "Invalid P2P parameters" }, 400);
      }

      const debitAcct = await this.storage.getRecord<LemonwayAccount>(
        `acct:${debitAccountId}`
      );
      const creditAcct = await this.storage.getRecord<LemonwayAccount>(
        `acct:${creditAccountId}`
      );
      if (!debitAcct || !creditAcct) {
        return jsonResponse(
          {
            error: `P2P account missing (${!debitAcct ? debitAccountId : creditAccountId})`,
          },
          404
        );
      }
      if (debitAcct.balance < amount) {
        return jsonResponse(
          {
            error: `Insufficient balance on ${debitAccountId} (${debitAcct.balance} < ${amount})`,
          },
          422
        );
      }

      await this.storage.setRecord(`acct:${debitAccountId}`, "account", {
        ...debitAcct,
        balance: debitAcct.balance - amount,
      });
      await this.storage.setRecord(`acct:${creditAccountId}`, "account", {
        ...creditAcct,
        balance: creditAcct.balance + amount,
      });

      const p2pId = deriveDeterministicNumericId(
        `p2p:${debitAccountId}:${creditAccountId}:${comment}:${Date.now()}`,
        9_400_000
      );
      const p2pTx: LemonwayP2pTransaction = {
        id: p2pId,
        status: LEMONWAY_DIRECTKIT_TX_STATUS.SUCCEEDED,
        debitAccountId,
        creditAccountId,
        debitAmount: amount,
        creditAmount: amount,
        comment,
        date: Math.floor(Date.now() / 1000),
      };
      await this.storage.setRecord(`p2p:${p2pId}`, "p2p", p2pTx);
      return jsonResponse({ transaction: p2pTx });
    }

    // GET /moneyouts
    if (subPath === "/moneyouts" && method === "GET") {
      const txIdFilter = parsedUrl.searchParams.get("transactionId");
      const commentFilter = parsedUrl.searchParams.get("transactionComment");
      const accountFilter = parsedUrl.searchParams.get("accountId");

      let all =
        await this.storage.listByKind<LemonwayMoneyOutTransaction>("moneyout");
      if (txIdFilter) {
        all = all.filter((t) => String(t.id) === txIdFilter);
      }
      if (accountFilter) {
        all = all.filter((t) => t.accountId === accountFilter);
      }
      if (commentFilter) {
        all = all.filter((t) => t.comment.includes(commentFilter));
      }
      all.sort((a, b) => b.date - a.date || b.id - a.id);
      return jsonResponse({ transactions: { value: all } });
    }

    // GET /moneyouts/{accountId}/iban
    const ibanMatch = /^\/moneyouts\/([^/]+)\/iban$/.exec(subPath);
    if (ibanMatch?.[1] && method === "GET") {
      const accountId = decodeURIComponent(ibanMatch[1]);
      const ibans =
        (await this.storage.getRecord<LemonwayPayoutIban[]>(
          `ibans:${accountId}`
        )) ?? [];
      return jsonResponse({ ibans });
    }

    // POST /moneyouts
    if (subPath === "/moneyouts" && method === "POST") {
      const accountId = String(bodyJson.accountId ?? "");
      const ibanId = Number(bodyJson.ibanId ?? 0);
      const totalAmount = Number(bodyJson.totalAmount ?? 0);
      const comment = String(bodyJson.comment ?? "");

      const acct = await this.storage.getRecord<LemonwayAccount>(
        `acct:${accountId}`
      );
      if (!acct) {
        return jsonResponse({ error: `Account ${accountId} not found` }, 404);
      }
      const ibans =
        (await this.storage.getRecord<LemonwayPayoutIban[]>(
          `ibans:${accountId}`
        )) ?? [];
      const targetIban = ibans.find(
        (i) =>
          i.id === ibanId && i.status === LEMONWAY_IBAN_STATUS.ACTIVATED_FOR_PAYOUT
      );
      if (!targetIban) {
        return jsonResponse(
          { error: `Active Status-5 IBAN ${ibanId} not found on ${accountId}` },
          422
        );
      }
      if (acct.balance < totalAmount) {
        return jsonResponse(
          {
            error: `Insufficient beneficiary wallet balance (${acct.balance} < ${totalAmount})`,
          },
          422
        );
      }

      await this.storage.setRecord(`acct:${accountId}`, "account", {
        ...acct,
        balance: acct.balance - totalAmount,
      });

      const moneyOutId = deriveDeterministicNumericId(
        `moneyout:${accountId}:${ibanId}:${comment}:${Date.now()}`,
        9_600_000
      );
      const moneyOutTx: LemonwayMoneyOutTransaction = {
        id: moneyOutId,
        status: LEMONWAY_DIRECTKIT_TX_STATUS.SUCCEEDED,
        accountId,
        ibanId,
        debitAmount: totalAmount,
        commissionAmount: 0,
        comment,
        errorCode: null,
        errorMessage: null,
        date: Math.floor(Date.now() / 1000),
      };
      await this.storage.setRecord(
        `moneyout:${moneyOutId}`,
        "moneyout",
        moneyOutTx
      );
      return jsonResponse({ transaction: moneyOutTx });
    }

    return jsonResponse(
      { error: `Unhandled Lemonway v2 endpoint: ${method} ${subPath}` },
      404
    );
  }

  // ---------------------------------------------------------------------------
  // Hosted Sandbox Browser Helpers (WebKit 3DS, Virtual IBAN Wire, Hosted KYC)
  // ---------------------------------------------------------------------------

  async getWebKitSession(
    webKitToken: string
  ): Promise<EmulatedWebKitSessionRecord | null> {
    return this.storage.getRecord<EmulatedWebKitSessionRecord>(
      `webkit:${webKitToken}`
    );
  }

  async completeWebKit3dsCheckout(params: {
    webKitToken: string;
    outcome:
      | "SUCCESS_FRICTIONLESS"
      | "SUCCESS_CHALLENGE_3DS"
      | "DECLINED_3DS"
      | "CANCELLED";
    webhookSecret: string;
  }): Promise<{
    session: EmulatedWebKitSessionRecord;
    redirectUrl: string;
    webhook: EmulatedSignedLemonwayWebhook;
  }> {
    const session = await this.getWebKitSession(params.webKitToken);
    if (!session) {
      throw new Error(`Lemonway WebKit token ${params.webKitToken} not found`);
    }
    const tx = await this.storage.getRecord<LemonwayMoneyInTransaction>(
      `moneyin:${session.transactionId}`
    );
    if (!tx) {
      throw new Error(
        `Lemonway Money-In transaction ${session.transactionId} not found`
      );
    }

    const isSuccess =
      params.outcome === "SUCCESS_FRICTIONLESS" ||
      params.outcome === "SUCCESS_CHALLENGE_3DS";

    if (session.status === "WAITING_3DS") {
      if (isSuccess) {
        // Realistic Lemonway Card CB PSP processing fee: ~0.9% + 0.20€
        const pspFeeCents = Math.round(tx.creditAmount * 0.009) + 20;
        const updatedTx: LemonwayMoneyInTransaction = {
          ...tx,
          status: LEMONWAY_DIRECTKIT_TX_STATUS.SUCCEEDED,
          pspFeeCents,
          errorCode: null,
          errorMessage: null,
        };
        await this.storage.setRecord(`moneyin:${tx.id}`, "moneyin", updatedTx);

        const acct = await this.storage.getRecord<LemonwayAccount>(
          `acct:${tx.accountId}`
        );
        if (acct) {
          await this.storage.setRecord(`acct:${tx.accountId}`, "account", {
            ...acct,
            balance: acct.balance + tx.creditAmount,
          });
        }
      } else {
        const isCancelled = params.outcome === "CANCELLED";
        const updatedTx: LemonwayMoneyInTransaction = {
          ...tx,
          status: isCancelled
            ? LEMONWAY_DIRECTKIT_TX_STATUS.CANCELLED
            : LEMONWAY_DIRECTKIT_TX_STATUS.ERROR,
          errorCode: isCancelled ? "USER_CANCELLED" : "3DS_AUTH_DECLINED",
          errorMessage: isCancelled
            ? "Paiement annulé par le payeur sur Lemonway WebKit"
            : "Authentification 3D Secure v2 refusée par la banque émettrice (Carte de test refus)",
        };
        await this.storage.setRecord(`moneyin:${tx.id}`, "moneyin", updatedTx);
      }
    }

    const updatedSession: EmulatedWebKitSessionRecord = {
      ...session,
      status: isSuccess
        ? "SUCCEEDED"
        : params.outcome === "CANCELLED"
          ? "CANCELLED"
          : "DECLINED",
    };
    await this.storage.setRecord(
      `webkit:${params.webKitToken}`,
      "webkit_session",
      updatedSession
    );

    const payload: LemonwayV2WebhookPayload = {
      EventId: `lw_wh_card_${tx.id}_${updatedSession.status.toLowerCase()}`,
      NotifCategory: LEMONWAY_NOTIF_CATEGORY.MONEYIN_CARD,
      IdTransaction: tx.id,
      AccountId: tx.accountId,
      Status: isSuccess ? 0 : 6,
      Amount: (tx.creditAmount / 100).toFixed(2),
      Comment: tx.comment,
      FailureReason: isSuccess
        ? null
        : params.outcome === "CANCELLED"
          ? "Session annulée par l'utilisateur"
          : "Refus d'authentification 3D Secure v2",
      Date: Math.floor(Date.now() / 1000),
    };
    const rawBody = JSON.stringify(payload);
    const signatureHeader = signWebhookWithKeyId({
      rawBody,
      secret: params.webhookSecret,
      keyId: "lw-sbx-emulator",
    });

    return {
      session: updatedSession,
      redirectUrl: isSuccess ? session.returnUrl : session.cancelUrl,
      webhook: { rawBody, signatureHeader, payload },
    };
  }

  async simulateIncomingVirtualIbanWire(params: {
    accountId: string;
    amountCents: number;
    comment: string;
    webhookSecret: string;
  }): Promise<{
    transaction: LemonwayMoneyInTransaction;
    webhook: EmulatedSignedLemonwayWebhook;
  }> {
    let acct = await this.storage.getRecord<LemonwayAccount>(
      `acct:${params.accountId}`
    );
    if (!acct) {
      acct = {
        id: params.accountId,
        internalId: deriveDeterministicNumericId(params.accountId, 100_000),
        status: LEMONWAY_ACCOUNT_STATUS.KYC_2_VERIFIED,
        accountType: 0,
        isBlocked: false,
        balance: 0,
      };
    }

    const txId = deriveDeterministicNumericId(
      `wire:${params.accountId}:${params.comment}:${Date.now()}:${crypto.randomUUID()}`,
      9_200_000
    );
    const pspFeeCents = Math.min(250, Math.max(50, Math.round(params.amountCents * 0.002)));

    const tx: LemonwayMoneyInTransaction = {
      id: txId,
      method: 1, // Bankwire SEPA Credit Transfer
      status: LEMONWAY_DIRECTKIT_TX_STATUS.SUCCEEDED,
      accountId: params.accountId,
      creditAmount: params.amountCents,
      commissionAmount: 0,
      pspFeeCents,
      comment: params.comment,
      webKitToken: null,
      errorCode: null,
      errorMessage: null,
      date: Math.floor(Date.now() / 1000),
    };
    await this.storage.setRecord(`moneyin:${txId}`, "moneyin", tx);
    await this.storage.setRecord(`acct:${params.accountId}`, "account", {
      ...acct,
      balance: acct.balance + params.amountCents,
    });

    const payload: LemonwayV2WebhookPayload = {
      EventId: `lw_wh_wire_${txId}_settled`,
      NotifCategory: LEMONWAY_NOTIF_CATEGORY.MONEYIN_BANKWIRE,
      IdTransaction: txId,
      AccountId: params.accountId,
      Status: 0,
      Amount: (params.amountCents / 100).toFixed(2),
      Comment: params.comment,
      Date: Math.floor(Date.now() / 1000),
    };
    const rawBody = JSON.stringify(payload);
    const signatureHeader = signWebhookWithKeyId({
      rawBody,
      secret: params.webhookSecret,
      keyId: "lw-sbx-emulator",
    });

    return {
      transaction: tx,
      webhook: { rawBody, signatureHeader, payload },
    };
  }

  async getHostedOnboardingSession(
    onboardingId: string
  ): Promise<EmulatedOnboardingRecord | null> {
    return this.storage.getRecord<EmulatedOnboardingRecord>(
      `onboarding:${onboardingId}`
    );
  }

  async completeHostedOnboarding(params: {
    onboardingId: string;
    rawTestIban: string;
    bic?: string;
    outcome?: "VERIFIED" | "PENDING" | "REJECTED";
    webhookSecret: string;
  }): Promise<{
    onboarding: EmulatedOnboardingRecord;
    maskedIban: string;
    ibanId: number;
    returnUrl: string;
    webhook: EmulatedSignedLemonwayWebhook;
  }> {
    const onboarding = await this.getHostedOnboardingSession(params.onboardingId);
    if (!onboarding) {
      throw new Error(`Lemonway onboarding session ${params.onboardingId} not found`);
    }

    const outcome = params.outcome ?? "VERIFIED";
    const maskedIban = maskIbanForDisplay(params.rawTestIban);
    const ibanId = deriveDeterministicNumericId(
      `iban:${onboarding.accountId}:${maskedIban}`,
      500_000
    );

    const existingAcct = await this.storage.getRecord<LemonwayAccount>(
      `acct:${onboarding.accountId}`
    );
    const targetAccountStatus =
      outcome === "VERIFIED"
        ? LEMONWAY_ACCOUNT_STATUS.KYC_2_VERIFIED
        : outcome === "PENDING"
          ? LEMONWAY_ACCOUNT_STATUS.KYC_PENDING_REVIEW
          : LEMONWAY_ACCOUNT_STATUS.KYC_REJECTED;

    const updatedAcct: LemonwayAccount = {
      id: onboarding.accountId,
      internalId:
        existingAcct?.internalId ??
        deriveDeterministicNumericId(onboarding.accountId, 200_000),
      email: onboarding.email,
      status: targetAccountStatus,
      accountType: 1,
      isBlocked: false,
      balance: existingAcct?.balance ?? 0,
      companyName: onboarding.companyName,
      siret: onboarding.siret,
    };
    await this.storage.setRecord(
      `acct:${onboarding.accountId}`,
      "account",
      updatedAcct
    );

    const ibanRecord: LemonwayPayoutIban = {
      id: ibanId,
      status:
        outcome === "VERIFIED"
          ? LEMONWAY_IBAN_STATUS.ACTIVATED_FOR_PAYOUT
          : outcome === "PENDING"
            ? LEMONWAY_IBAN_STATUS.WAITING_VALIDATION
            : LEMONWAY_IBAN_STATUS.REJECTED_OR_DISABLED,
      iban: maskedIban,
      bic: (params.bic ?? "BNPAFRPPXXX").toUpperCase(),
      holder: onboarding.companyName || onboarding.email,
      comment: "IBAN enregistré sur portail hébergé Lemonway Sandbox",
    };
    await this.storage.setRecord(`ibans:${onboarding.accountId}`, "ibans", [
      ibanRecord,
    ]);

    const updatedOnboarding: EmulatedOnboardingRecord = {
      ...onboarding,
      status:
        outcome === "VERIFIED"
          ? "VERIFIED"
          : outcome === "REJECTED"
            ? "REJECTED"
            : "IN_PROGRESS",
    };
    await this.storage.setRecord(
      `onboarding:${params.onboardingId}`,
      "onboarding",
      updatedOnboarding
    );

    const payload: LemonwayV2WebhookPayload = {
      EventId: `lw_wh_kyc_${onboarding.accountId}_${outcome.toLowerCase()}_${Date.now()}`,
      NotifCategory: LEMONWAY_NOTIF_CATEGORY.KYC_DOCUMENT_CHANGE,
      AccountId: onboarding.accountId,
      ExtId: onboarding.accountId,
      Status: targetAccountStatus,
      Date: Math.floor(Date.now() / 1000),
    };
    const rawBody = JSON.stringify(payload);
    const signatureHeader = signWebhookWithKeyId({
      rawBody,
      secret: params.webhookSecret,
      keyId: "lw-sbx-emulator",
    });

    const sep = onboarding.returnUrl.includes("?") ? "&" : "?";
    return {
      onboarding: updatedOnboarding,
      maskedIban,
      ibanId,
      returnUrl: `${onboarding.returnUrl}${sep}lemonway_kyc=synced`,
      webhook: { rawBody, signatureHeader, payload },
    };
  }

  async simulateCardChargebackOrSepaRecall(params: {
    originalMoneyInId: number;
    kind: "CHARGEBACK" | "SCT_RECALL";
    reason?: string;
    webhookSecret: string;
  }): Promise<{
    originalTx: LemonwayMoneyInTransaction;
    webhook: EmulatedSignedLemonwayWebhook;
  }> {
    const origTx = await this.storage.getRecord<LemonwayMoneyInTransaction>(
      `moneyin:${params.originalMoneyInId}`
    );
    if (!origTx) {
      throw new Error(
        `Original Money-In transaction ${params.originalMoneyInId} not found`
      );
    }
    const payload: LemonwayV2WebhookPayload = {
      EventId: `lw_wh_${params.kind.toLowerCase()}_${origTx.id}_${Date.now()}`,
      NotifCategory:
        params.kind === "CHARGEBACK"
          ? LEMONWAY_NOTIF_CATEGORY.MONEYIN_CHARGEBACK
          : LEMONWAY_NOTIF_CATEGORY.MONEYIN_SCT_RECALL,
      IdTransaction: origTx.id,
      AccountId: origTx.accountId,
      Status: LEMONWAY_DIRECTKIT_TX_STATUS.ERROR,
      Amount: (origTx.creditAmount / 100).toFixed(2),
      Comment: origTx.comment,
      FailureReason:
        params.reason ??
        (params.kind === "CHARGEBACK"
          ? "Impayé / Chargeback carte contesté auprès de la banque émettrice"
          : "Demande de rappel SEPA (SCT Recall)"),
      Date: Math.floor(Date.now() / 1000),
    };
    const rawBody = JSON.stringify(payload);
    const signatureHeader = signWebhookWithKeyId({
      rawBody,
      secret: params.webhookSecret,
      keyId: "lw-sbx-emulator",
    });
    return {
      originalTx: origTx,
      webhook: { rawBody, signatureHeader, payload },
    };
  }

  async getAccountWalletBalanceCents(accountId: string): Promise<number> {
    if (accountId === this.merchantScAccountId) {
      const sc = await this.ensureMerchantScWallet();
      return sc.balance;
    }
    const acct = await this.storage.getRecord<LemonwayAccount>(
      `acct:${accountId}`
    );
    return acct?.balance ?? 0;
  }
}
