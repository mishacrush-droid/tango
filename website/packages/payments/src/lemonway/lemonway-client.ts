import {
  lemonwayAccountEnvelopeSchema,
  lemonwayCardWebInitResponseSchema,
  lemonwayGetIbansResponseSchema,
  lemonwayHostedOnboardingResponseSchema,
  lemonwayMoneyInsQueryResponseSchema,
  lemonwayMoneyOutResponseSchema,
  lemonwayMoneyOutsQueryResponseSchema,
  lemonwayOAuthTokenResponseSchema,
  lemonwayP2pQueryResponseSchema,
  lemonwayP2pResponseSchema,
  lemonwayRefundResponseSchema,
  lemonwayRefundsQueryResponseSchema,
  lemonwayVirtualIbanResponseSchema,
  type LemonwayAccount,
  type LemonwayCardWebInitResponse,
  type LemonwayHostedOnboardingResponse,
  type LemonwayMoneyInTransaction,
  type LemonwayMoneyOutResponse,
  type LemonwayMoneyOutTransaction,
  type LemonwayP2pResponse,
  type LemonwayP2pTransaction,
  type LemonwayPayoutIban,
  type LemonwayRefundResponse,
  type LemonwayRefundTransaction,
  type LemonwayVirtualIbanResponse,
} from "./lemonway-types";

export type LemonwayFetchFn = (
  input: string,
  init?: RequestInit
) => Promise<Response>;

export interface LemonwayRestV2ClientConfig {
  /** Target Lemonway environment: selects `/dev/` (sandbox) vs `/prod/` (live). */
  environment?: "sandbox" | "live";
  /** Base API origin, e.g. `https://sandbox-api.lemonway.fr` or `https://api.lemonway.fr`. */
  apiBaseUrl: string;
  /** Base WebKit origin, e.g. `https://sandbox-webkit.lemonway.fr` or local hosted WebKit route. */
  webkitBaseUrl: string;
  /** Lemonway Sandbox/Live environment slug, e.g. `tango-sandbox`. */
  environmentName: string;
  /** Basic API key generated in Lemonway Dashboard for OAuth 2.0 `client_credentials`. */
  basicApiKey: string;
  /** Merchant commission account ID in Lemonway (default `SC`). */
  merchantScAccountId?: string;
  /** Default PSU-IP-Address header required by Lemonway DirectKit REST API v2. */
  defaultPsuIp?: string;
  /** Default PSU-User-Agent header. */
  defaultUserAgent?: string;
  /** When true, builds hosted WebKit URLs pointing at Tango's local Sandbox WebKit route. */
  useLocalEmulatorWebkit?: boolean;
  /** Local app origin used when `useLocalEmulatorWebkit` is true. */
  appUrl?: string;
  /** Custom HTTP transport (used by local 1:1 Conformance Emulator or unit tests). */
  fetchImpl?: LemonwayFetchFn;
}

export class LemonwayApiError extends Error {
  public readonly statusCode: number;
  public readonly errorBody: string;

  constructor(message: string, statusCode: number, errorBody: string) {
    super(message);
    this.name = "LemonwayApiError";
    this.statusCode = statusCode;
    this.errorBody = errorBody;
  }
}

export class LemonwayOAuthTokenManager {
  private cachedAccessToken: string | null = null;
  private expiresAtEpochMs = 0;
  public tokenFetchCount = 0;

  constructor(
    private readonly oauthEndpointUrl: string,
    private readonly basicApiKey: string,
    private readonly fetchImpl: LemonwayFetchFn
  ) {}

  invalidate(): void {
    this.cachedAccessToken = null;
    this.expiresAtEpochMs = 0;
  }

  async getAccessToken(nowMs = Date.now()): Promise<string> {
    if (this.cachedAccessToken && nowMs + 60_000 < this.expiresAtEpochMs) {
      return this.cachedAccessToken;
    }

    this.tokenFetchCount += 1;
    const response = await this.fetchImpl(this.oauthEndpointUrl, {
      method: "POST",
      headers: {
        Authorization: `Basic ${this.basicApiKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: "grant_type=client_credentials",
    });

    const rawText = await response.text();
    if (!response.ok) {
      throw new LemonwayApiError(
        `Lemonway OAuth 2.0 token request failed (${response.status})`,
        response.status,
        rawText.slice(0, 400)
      );
    }

    const parsed = lemonwayOAuthTokenResponseSchema.parse(JSON.parse(rawText));
    this.cachedAccessToken = parsed.access_token;
    this.expiresAtEpochMs = nowMs + parsed.expires_in * 1000;
    return parsed.access_token;
  }
}

export class LemonwayRestV2Client {
  public readonly tokenManager: LemonwayOAuthTokenManager;
  public readonly merchantScAccountId: string;
  public readonly environment: "sandbox" | "live";
  private readonly directKitV2BaseUrl: string;
  private readonly webkitPathSegment: "dev" | "prod";
  private readonly fetchImpl: LemonwayFetchFn;
  private readonly defaultPsuIp: string;
  private readonly defaultUserAgent: string;

  constructor(public readonly config: LemonwayRestV2ClientConfig) {
    const trimmedBase = config.apiBaseUrl.replace(/\/+$/, "");
    this.environment = config.environment ?? "sandbox";
    this.webkitPathSegment = this.environment === "live" ? "prod" : "dev";

    if (this.environment === "live") {
      const lowerApi = trimmedBase.toLowerCase();
      const lowerWebkit = config.webkitBaseUrl.toLowerCase();
      if (config.useLocalEmulatorWebkit) {
        throw new Error(
          "LemonwayRestV2Client live mode forbids useLocalEmulatorWebkit=true"
        );
      }
      if (
        lowerApi.includes("sandbox") ||
        lowerApi.includes("localhost") ||
        lowerWebkit.includes("sandbox") ||
        lowerWebkit.includes("localhost")
      ) {
        throw new Error(
          "LemonwayRestV2Client live mode forbids sandbox or localhost Lemonway endpoints"
        );
      }
    }

    this.fetchImpl = config.fetchImpl ?? ((url, init) => globalThis.fetch(url, init));
    this.directKitV2BaseUrl = `${trimmedBase}/mb/${encodeURIComponent(
      config.environmentName
    )}/${this.webkitPathSegment}/directkitrest/v2`;
    this.merchantScAccountId = config.merchantScAccountId ?? "SC";
    this.defaultPsuIp = config.defaultPsuIp ?? "127.0.0.1";
    this.defaultUserAgent =
      config.defaultUserAgent ?? "TangoSequestre-LemonwayV2/1.0";

    this.tokenManager = new LemonwayOAuthTokenManager(
      `${trimmedBase}/oauth/api/v1/oauth/token`,
      config.basicApiKey,
      this.fetchImpl
    );
  }

  buildWebKitCheckoutUrl(webKitToken: string, locale: "fr" | "en" = "fr"): string {
    if (this.config.useLocalEmulatorWebkit) {
      return `/sandbox/lemonway-webkit?moneyintoken=${encodeURIComponent(
        webKitToken
      )}&lang=${locale}`;
    }
    const webkitBase = this.config.webkitBaseUrl.replace(/\/+$/, "");
    return `${webkitBase}/${encodeURIComponent(
      this.config.environmentName
    )}/${this.webkitPathSegment}/?moneyintoken=${encodeURIComponent(webKitToken)}&lang=${locale}`;
  }

  private async requestJson<T>(params: {
    method: "GET" | "POST" | "PUT";
    path: string;
    body?: Record<string, unknown>;
    psuIp?: string;
    psuUserAgent?: string;
    retryOn401?: boolean;
  }): Promise<T> {
    const accessToken = await this.tokenManager.getAccessToken();
    const url = `${this.directKitV2BaseUrl}${params.path}`;
    const headers: Record<string, string> = {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/json",
      "Content-Type": "application/json; charset=utf-8",
      "PSU-IP-Address": params.psuIp?.trim() || this.defaultPsuIp,
      "PSU-User-Agent": params.psuUserAgent?.trim() || this.defaultUserAgent,
    };

    const response = await this.fetchImpl(url, {
      method: params.method,
      headers,
      body: params.body ? JSON.stringify(params.body) : undefined,
    });

    if (response.status === 401 && params.retryOn401 !== false) {
      this.tokenManager.invalidate();
      return this.requestJson<T>({ ...params, retryOn401: false });
    }

    const rawText = await response.text();
    if (!response.ok) {
      throw new LemonwayApiError(
        `Lemonway v2 ${params.method} ${params.path} failed (${response.status})`,
        response.status,
        rawText.slice(0, 500)
      );
    }

    return JSON.parse(rawText) as T;
  }

  async getAccount(accountId: string): Promise<LemonwayAccount | null> {
    try {
      const raw = await this.requestJson<unknown>({
        method: "GET",
        path: `/accounts/${encodeURIComponent(accountId)}`,
      });
      return lemonwayAccountEnvelopeSchema.parse(raw).account;
    } catch (err) {
      if (err instanceof LemonwayApiError && err.statusCode === 404) {
        return null;
      }
      throw err;
    }
  }

  async ensureEscrowAccount(params: {
    escrowAccountId: string;
    sequestreId: string;
    payerEmail: string;
  }): Promise<LemonwayAccount> {
    const existing = await this.getAccount(params.escrowAccountId);
    if (existing) {
      return existing;
    }
    const raw = await this.requestJson<unknown>({
      method: "POST",
      path: "/accounts/individual",
      body: {
        accountId: params.escrowAccountId,
        email: params.payerEmail,
        firstName: "Sequestre",
        lastName: params.sequestreId.slice(0, 20),
        nationality: "FRA",
        payerOrBeneficiary: 1,
        birth: {
          date: "1990/01/01",
          city: "Paris",
          country: "FRA",
        },
      },
    });
    return lemonwayAccountEnvelopeSchema.parse(raw).account;
  }

  async ensureLegalBeneficiaryAccount(params: {
    accountId: string;
    email: string;
    displayName: string;
    companyName: string;
    siret: string;
  }): Promise<LemonwayAccount> {
    const existing = await this.getAccount(params.accountId);
    if (existing) {
      return existing;
    }
    const nameParts = params.displayName.trim().split(/\s+/);
    const firstName = nameParts[0] || "Freelance";
    const lastName = nameParts.slice(1).join(" ") || "Independant";
    const raw = await this.requestJson<unknown>({
      method: "POST",
      path: "/accounts/legal",
      body: {
        accountId: params.accountId,
        email: params.email,
        firstName,
        lastName,
        nationality: "FRA",
        payerOrBeneficiary: 2,
        birth: {
          date: "1988/06/15",
          city: "Paris",
          country: "FRA",
        },
        company: {
          name: params.companyName || params.displayName,
          description: "Prestataire independant Tango Sequestre",
          identificationNumber: params.siret.replace(/\s+/g, "") || "00000000000000",
        },
      },
    });
    return lemonwayAccountEnvelopeSchema.parse(raw).account;
  }

  async createCompanyHostedOnboarding(params: {
    accountId: string;
    email: string;
    companyName: string;
    siret: string;
    returnUrl: string;
    cancelUrl?: string;
    errorUrl?: string;
  }): Promise<LemonwayHostedOnboardingResponse> {
    const raw = await this.requestJson<unknown>({
      method: "POST",
      path: "/onboardings/company",
      body: {
        accountId: params.accountId,
        email: params.email,
        companyName: params.companyName,
        identificationNumber: params.siret.replace(/\s+/g, ""),
        redirectUrls: {
          returnUrl: params.returnUrl,
          cancelUrl: params.cancelUrl ?? params.returnUrl,
          errorUrl: params.errorUrl ?? params.returnUrl,
        },
      },
    });
    return lemonwayHostedOnboardingResponseSchema.parse(raw);
  }

  async ensureIndividualBeneficiaryAccount(params: {
    accountId: string;
    email: string;
    displayName: string;
    siret?: string;
    psuIp?: string;
    psuUserAgent?: string;
  }): Promise<LemonwayAccount> {
    const existing = await this.getAccount(params.accountId);
    if (existing) {
      return existing;
    }
    const nameParts = params.displayName.trim().split(/\s+/);
    const firstName = nameParts[0] || "Freelance";
    const lastName = nameParts.slice(1).join(" ") || "Independant";
    const raw = await this.requestJson<unknown>({
      method: "POST",
      path: "/accounts/individual",
      psuIp: params.psuIp,
      psuUserAgent: params.psuUserAgent,
      body: {
        accountId: params.accountId,
        email: params.email,
        firstName,
        lastName,
        nationality: "FRA",
        payerOrBeneficiary: 2,
        siret: params.siret?.replace(/\s+/g, "") || undefined,
        birth: {
          date: "1988/06/15",
          city: "Paris",
          country: "FRA",
        },
      },
    });
    return lemonwayAccountEnvelopeSchema.parse(raw).account;
  }

  async createIndividualHostedOnboarding(params: {
    accountId: string;
    email: string;
    displayName: string;
    siret?: string;
    returnUrl: string;
    cancelUrl?: string;
    errorUrl?: string;
    psuIp?: string;
    psuUserAgent?: string;
  }): Promise<LemonwayHostedOnboardingResponse> {
    const raw = await this.requestJson<unknown>({
      method: "POST",
      path: "/onboardings/individual",
      psuIp: params.psuIp,
      psuUserAgent: params.psuUserAgent,
      body: {
        accountId: params.accountId,
        email: params.email,
        displayName: params.displayName,
        identificationNumber: params.siret?.replace(/\s+/g, "") ?? "",
        redirectUrls: {
          returnUrl: params.returnUrl,
          cancelUrl: params.cancelUrl ?? params.returnUrl,
          errorUrl: params.errorUrl ?? params.returnUrl,
        },
      },
    });
    return lemonwayHostedOnboardingResponseSchema.parse(raw);
  }

  async createCardWebInit(params: {
    accountId: string;
    totalAmountCents: number;
    commissionAmountCents?: number;
    comment: string;
    returnUrl: string;
    cancelUrl: string;
    errorUrl: string;
    psuIp?: string;
    psuUserAgent?: string;
  }): Promise<LemonwayCardWebInitResponse> {
    const raw = await this.requestJson<unknown>({
      method: "POST",
      path: "/moneyins/card/webinit",
      psuIp: params.psuIp,
      psuUserAgent: params.psuUserAgent,
      body: {
        accountId: params.accountId,
        totalAmount: params.totalAmountCents,
        commissionAmount: params.commissionAmountCents ?? 0,
        comment: params.comment,
        returnUrl: params.returnUrl,
        cancelUrl: params.cancelUrl,
        errorUrl: params.errorUrl,
        autoCommission: false,
        registerCard: false,
        threeDS: {
          mode: "FORCE_3DS",
        },
      },
    });
    return lemonwayCardWebInitResponseSchema.parse(raw);
  }

  async createDedicatedVirtualIban(params: {
    accountId: string;
    country?: "FR";
    comment?: string;
    psuIp?: string;
    psuUserAgent?: string;
  }): Promise<LemonwayVirtualIbanResponse> {
    const raw = await this.requestJson<unknown>({
      method: "POST",
      path: "/moneyins/bankwire/iban/create",
      psuIp: params.psuIp,
      psuUserAgent: params.psuUserAgent,
      body: {
        wallet: params.accountId,
        country: params.country ?? "FR",
        comment: params.comment ?? "",
      },
    });
    return lemonwayVirtualIbanResponseSchema.parse(raw);
  }

  async findMoneyIns(params: {
    transactionId?: number | string | null;
    transactionComment?: string | null;
    accountId?: string | null;
  }): Promise<LemonwayMoneyInTransaction[]> {
    const search = new URLSearchParams();
    if (params.transactionId !== undefined && params.transactionId !== null) {
      search.set("transactionId", String(params.transactionId));
    }
    if (params.transactionComment) {
      search.set("transactionComment", params.transactionComment);
    }
    if (params.accountId) {
      search.set("accountId", params.accountId);
    }
    const qs = search.toString();
    const raw = await this.requestJson<unknown>({
      method: "GET",
      path: `/moneyins${qs ? `?${qs}` : ""}`,
    });
    return lemonwayMoneyInsQueryResponseSchema.parse(raw).transactions.value;
  }

  async createP2pTransfer(params: {
    debitAccountId: string;
    creditAccountId: string;
    amountCents: number;
    comment: string;
    psuIp?: string;
    psuUserAgent?: string;
  }): Promise<LemonwayP2pResponse> {
    const raw = await this.requestJson<unknown>({
      method: "POST",
      path: "/p2p",
      psuIp: params.psuIp,
      psuUserAgent: params.psuUserAgent,
      body: {
        debitAccountId: params.debitAccountId,
        creditAccountId: params.creditAccountId,
        amount: params.amountCents,
        comment: params.comment,
      },
    });
    return lemonwayP2pResponseSchema.parse(raw);
  }

  async findP2pTransfers(params: {
    transactionId?: number | string | null;
    transactionComment?: string | null;
    accountId?: string | null;
  }): Promise<LemonwayP2pTransaction[]> {
    const search = new URLSearchParams();
    if (params.transactionId !== undefined && params.transactionId !== null) {
      search.set("transactionId", String(params.transactionId));
    }
    if (params.transactionComment) {
      search.set("transactionComment", params.transactionComment);
    }
    if (params.accountId) {
      search.set("accountId", params.accountId);
    }
    const qs = search.toString();
    const raw = await this.requestJson<unknown>({
      method: "GET",
      path: `/p2p${qs ? `?${qs}` : ""}`,
    });
    return lemonwayP2pQueryResponseSchema.parse(raw).transactions.value;
  }

  async getPayoutIbans(accountId: string): Promise<LemonwayPayoutIban[]> {
    const raw = await this.requestJson<unknown>({
      method: "GET",
      path: `/moneyouts/${encodeURIComponent(accountId)}/iban`,
    });
    return lemonwayGetIbansResponseSchema.parse(raw).ibans;
  }

  async createMoneyOut(params: {
    accountId: string;
    ibanId: number;
    totalAmountCents: number;
    comment: string;
    psuIp?: string;
    psuUserAgent?: string;
  }): Promise<LemonwayMoneyOutResponse> {
    const raw = await this.requestJson<unknown>({
      method: "POST",
      path: "/moneyouts",
      psuIp: params.psuIp,
      psuUserAgent: params.psuUserAgent,
      body: {
        accountId: params.accountId,
        ibanId: params.ibanId,
        totalAmount: params.totalAmountCents,
        commissionAmount: 0,
        autoCommission: false,
        comment: params.comment,
      },
    });
    return lemonwayMoneyOutResponseSchema.parse(raw);
  }

  async findMoneyOuts(params: {
    transactionId?: number | string | null;
    transactionComment?: string | null;
    accountId?: string | null;
  }): Promise<LemonwayMoneyOutTransaction[]> {
    const search = new URLSearchParams();
    if (params.transactionId !== undefined && params.transactionId !== null) {
      search.set("transactionId", String(params.transactionId));
    }
    if (params.transactionComment) {
      search.set("transactionComment", params.transactionComment);
    }
    if (params.accountId) {
      search.set("accountId", params.accountId);
    }
    const qs = search.toString();
    const raw = await this.requestJson<unknown>({
      method: "GET",
      path: `/moneyouts${qs ? `?${qs}` : ""}`,
    });
    return lemonwayMoneyOutsQueryResponseSchema.parse(raw).transactions.value;
  }

  async refundMoneyIn(params: {
    transactionId: number | string;
    amountToRefundCents: number;
    comment: string;
    linkedP2pIds?: number[];
    psuIp?: string;
    psuUserAgent?: string;
  }): Promise<LemonwayRefundResponse> {
    const raw = await this.requestJson<unknown>({
      method: "PUT",
      path: `/moneyins/${encodeURIComponent(String(params.transactionId))}/refund`,
      psuIp: params.psuIp,
      psuUserAgent: params.psuUserAgent,
      body: {
        amountToRefund: params.amountToRefundCents,
        comment: params.comment,
        ...(params.linkedP2pIds && params.linkedP2pIds.length > 0
          ? { linkedP2pIds: params.linkedP2pIds }
          : {}),
      },
    });
    return lemonwayRefundResponseSchema.parse(raw);
  }

  async findRefunds(params: {
    transactionId?: number | string | null;
    transactionComment?: string | null;
    accountId?: string | null;
  }): Promise<LemonwayRefundTransaction[]> {
    const search = new URLSearchParams();
    if (params.transactionId !== undefined && params.transactionId !== null) {
      search.set("transactionId", String(params.transactionId));
    }
    if (params.transactionComment) {
      search.set("transactionComment", params.transactionComment);
    }
    if (params.accountId) {
      search.set("accountId", params.accountId);
    }
    const qs = search.toString();
    const raw = await this.requestJson<unknown>({
      method: "GET",
      path: `/refunds${qs ? `?${qs}` : ""}`,
    });
    return lemonwayRefundsQueryResponseSchema.parse(raw).transactions.value;
  }
}
