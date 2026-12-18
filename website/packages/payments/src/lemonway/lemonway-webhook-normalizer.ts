import crypto from "node:crypto";
import {
  canonicalProviderEventSchema,
  signWebhookWithKeyId,
  verifyWebhookWithKeyRotation,
  type CanonicalProviderEvent,
} from "../stage2-contracts";
import { LemonwayRestV2Client } from "./lemonway-client";
import { mapLemonwayAccountToKycStatus } from "./lemonway-kyc-provider";
import {
  LEMONWAY_DIRECTKIT_TX_STATUS,
  LEMONWAY_NOTIF_CATEGORY,
  lemonwayV2WebhookPayloadSchema,
  type LemonwayV2WebhookPayload,
} from "./lemonway-types";

function extractCommentTag(comment: string, tag: string): string | null {
  const regex = new RegExp(`(?:^|\\|)${tag}:([^|]+)`);
  const match = regex.exec(comment);
  return match?.[1] ?? null;
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Verifies inbound Lemonway notification authenticity via either:
 *   1. HMAC signature (`x-lemonway-signature` / `x-tango-psp-signature`, used by
 *      the local conformance emulator or a signing gateway), OR
 *   2. Lemonway DirectKit native secret URL token (`?token=...`) + optional IP allowlist.
 *
 * For EVERY event category (KYC, Money-In, Money-Out, Refund, Chargeback/Recall),
 * this function ALWAYS executes an authoritative server-to-server Verify-by-Fetch GET
 * against Lemonway DirectKit REST API v2 so forged, missing-field, or spoofed payloads
 * can never synthesize settled money movements or mis-scale amounts.
 */
export async function verifyAndNormalizeLemonwayWebhook(params: {
  rawBody: string;
  signatureHeader?: string;
  webhookToken?: string;
  expectedWebhookToken?: string;
  sourceIp?: string;
  allowedIps?: readonly string[];
  activeSecret: string;
  previousSecret?: string;
  client: LemonwayRestV2Client;
  environment?: "sandbox" | "live";
}): Promise<{
  canonicalEvent: CanonicalProviderEvent;
  signedCanonicalRawBody: string;
  signedCanonicalHeader: string;
  rawNotification: LemonwayV2WebhookPayload;
  authMethod: "hmac" | "url_token_and_fetch";
}> {
  const trimmedSig = params.signatureHeader?.trim() ?? "";
  const trimmedToken = params.webhookToken?.trim() ?? "";
  const expectedToken = params.expectedWebhookToken?.trim() ?? "";
  let authMethod: "hmac" | "url_token_and_fetch";

  if (trimmedSig) {
    verifyWebhookWithKeyRotation({
      rawBody: params.rawBody,
      signatureHeader: trimmedSig,
      activeSecret: params.activeSecret,
      previousSecret: params.previousSecret,
      toleranceSeconds: 300,
      enforceTimestampWindow: true,
    });
    authMethod = "hmac";
  } else if (trimmedToken && expectedToken) {
    if (!timingSafeStringEqual(trimmedToken, expectedToken)) {
      throw new Error("Invalid Lemonway webhook secret token");
    }
    const allowlist = (params.allowedIps ?? [])
      .map((ip) => ip.trim())
      .filter(Boolean);
    if (allowlist.length > 0) {
      const incomingIp = params.sourceIp?.trim() ?? "";
      if (!incomingIp || !allowlist.includes(incomingIp)) {
        throw new Error(
          `Lemonway webhook source IP "${incomingIp || "unknown"}" is not in LEMONWAY_ALLOWED_IPS`
        );
      }
    }
    authMethod = "url_token_and_fetch";
  } else {
    throw new Error(
      "Missing Lemonway webhook authentication: provide a valid signature header or configured webhook token"
    );
  }

  const parsedJson: unknown = JSON.parse(params.rawBody);
  const notif = lemonwayV2WebhookPayloadSchema.parse(parsedJson);
  const env = params.environment ?? "sandbox";
  const nowIso = new Date().toISOString();

  let canonical: CanonicalProviderEvent;

  if (
    notif.NotifCategory === LEMONWAY_NOTIF_CATEGORY.KYC_DOCUMENT_CHANGE ||
    notif.NotifCategory === LEMONWAY_NOTIF_CATEGORY.ACCOUNT_STATUS_CHANGE
  ) {
    const accountId = notif.AccountId ?? notif.ExtId;
    if (!accountId) {
      throw new Error("Lemonway KYC webhook missing AccountId / ExtId");
    }
    const account = await params.client.getAccount(accountId);
    if (!account) {
      throw new Error(`Lemonway Verify-by-Fetch: account ${accountId} not found`);
    }
    const ibans = await params.client.getPayoutIbans(accountId);
    const mapped = mapLemonwayAccountToKycStatus(account, ibans);

    canonical = canonicalProviderEventSchema.parse({
      eventId:
        notif.EventId ??
        `lw_evt_kyc_${accountId}_${account.status}_${mapped.status}`,
      eventType: "kyc.capabilities_updated",
      environment: env,
      providerAccountId: accountId,
      providerReference: accountId,
      amountCents: 0,
      currency: "EUR",
      kycStatus: mapped.status,
      kycRequirements: mapped.requirements,
      occurredAtIso: nowIso,
    });
  } else if (
    notif.NotifCategory === LEMONWAY_NOTIF_CATEGORY.MONEYIN_CARD ||
    notif.NotifCategory === LEMONWAY_NOTIF_CATEGORY.MONEYIN_BANKWIRE ||
    notif.NotifCategory === LEMONWAY_NOTIF_CATEGORY.MONEYIN_SDD
  ) {
    if (!notif.IdTransaction) {
      throw new Error("Lemonway Money-In webhook missing IdTransaction");
    }
    const found = await params.client.findMoneyIns({
      transactionId: notif.IdTransaction,
    });
    const tx = found[0];
    if (!tx) {
      throw new Error(
        `Lemonway Verify-by-Fetch: Money-In transaction ${notif.IdTransaction} not found`
      );
    }

    const sequestreId = extractCommentTag(tx.comment, "SEQ");
    const rail =
      notif.NotifCategory === LEMONWAY_NOTIF_CATEGORY.MONEYIN_BANKWIRE
        ? "SEPA_CREDIT_TRANSFER"
        : notif.NotifCategory === LEMONWAY_NOTIF_CATEGORY.MONEYIN_SDD
          ? "SEPA_DIRECT_DEBIT"
          : "CARD_CB";

    const eventType =
      tx.status === LEMONWAY_DIRECTKIT_TX_STATUS.SUCCEEDED
        ? "payment.succeeded"
        : tx.status === LEMONWAY_DIRECTKIT_TX_STATUS.ERROR ||
            tx.status === LEMONWAY_DIRECTKIT_TX_STATUS.CANCELLED
          ? "payment.failed"
          : "payment.pending";

    canonical = canonicalProviderEventSchema.parse({
      eventId: notif.EventId ?? `lw_evt_min_${tx.id}_st_${tx.status}`,
      eventType,
      environment: env,
      providerAccountId: tx.accountId,
      providerReference: `LW_MIN_${tx.id}`,
      sequestreId,
      amountCents: tx.creditAmount,
      currency: "EUR",
      rail,
      failureReason:
        eventType === "payment.failed"
          ? tx.errorMessage ??
            notif.FailureReason ??
            "Paiement refusé ou annulé sur Lemonway 3DS"
          : null,
      occurredAtIso: nowIso,
      settlementValueDateIso: nowIso.slice(0, 10),
    });
  } else if (
    notif.NotifCategory === LEMONWAY_NOTIF_CATEGORY.MONEYIN_CHARGEBACK ||
    notif.NotifCategory === LEMONWAY_NOTIF_CATEGORY.MONEYIN_SCT_RECALL
  ) {
    if (!notif.IdTransaction) {
      throw new Error("Lemonway Chargeback/Recall webhook missing IdTransaction");
    }
    const found = await params.client.findMoneyIns({
      transactionId: notif.IdTransaction,
    });
    const tx = found[0];
    if (!tx) {
      throw new Error(
        `Lemonway Verify-by-Fetch: original Money-In ${notif.IdTransaction} not found for chargeback/recall`
      );
    }
    const isChargeback =
      notif.NotifCategory === LEMONWAY_NOTIF_CATEGORY.MONEYIN_CHARGEBACK;
    canonical = canonicalProviderEventSchema.parse({
      eventId:
        notif.EventId ??
        `lw_evt_${isChargeback ? "cb" : "recall"}_${tx.id}`,
      eventType: isChargeback ? "payment.chargeback" : "payment.sepa_return",
      environment: env,
      providerAccountId: tx.accountId,
      providerReference: `LW_MIN_${tx.id}`,
      sequestreId: extractCommentTag(tx.comment, "SEQ"),
      amountCents: tx.creditAmount,
      currency: "EUR",
      rail: isChargeback ? "CARD_CB" : "SEPA_CREDIT_TRANSFER",
      failureReason:
        notif.FailureReason ??
        (isChargeback
          ? "Chargeback carte reçu via Lemonway"
          : "Rappel SEPA (SCT Recall) reçu via Lemonway"),
      occurredAtIso: nowIso,
      settlementValueDateIso: nowIso.slice(0, 10),
    });
  } else if (notif.NotifCategory === LEMONWAY_NOTIF_CATEGORY.MONEYOUT_STATUS) {
    if (!notif.IdTransaction) {
      throw new Error("Lemonway Money-Out webhook missing IdTransaction");
    }
    // Mandatory server-to-server Verify-by-Fetch against DirectKit REST v2
    const found = await params.client.findMoneyOuts({
      transactionId: notif.IdTransaction,
    });
    const tx = found[0];
    if (!tx) {
      throw new Error(
        `Lemonway Verify-by-Fetch: Money-Out transaction ${notif.IdTransaction} not found`
      );
    }

    const isSuccess = tx.status === LEMONWAY_DIRECTKIT_TX_STATUS.SUCCEEDED;
    const isFailure =
      tx.status === LEMONWAY_DIRECTKIT_TX_STATUS.ERROR ||
      tx.status === LEMONWAY_DIRECTKIT_TX_STATUS.CANCELLED;
    const instructionId = extractCommentTag(tx.comment, "PAYOUT");

    canonical = canonicalProviderEventSchema.parse({
      eventId: notif.EventId ?? `lw_evt_mout_${tx.id}_st_${tx.status}`,
      eventType: isSuccess
        ? "release.succeeded"
        : isFailure
          ? "release.failed"
          : "release.pending",
      environment: env,
      providerAccountId: tx.accountId,
      providerReference: `LW_MOUT_${tx.id}`,
      instructionId,
      amountCents: tx.debitAmount,
      currency: "EUR",
      failureReason: isFailure
        ? tx.errorMessage ??
          notif.FailureReason ??
          "Virement SEPA sortant rejeté par la banque bénéficiaire"
        : null,
      occurredAtIso: nowIso,
      settlementValueDateIso: nowIso.slice(0, 10),
    });
  } else if (notif.NotifCategory === LEMONWAY_NOTIF_CATEGORY.MONEYIN_REFUND) {
    if (!notif.IdTransaction) {
      throw new Error("Lemonway Refund webhook missing IdTransaction");
    }
    // Mandatory server-to-server Verify-by-Fetch against DirectKit REST v2
    const found = await params.client.findRefunds({
      transactionId: notif.IdTransaction,
    });
    const tx = found[0];
    if (!tx) {
      throw new Error(
        `Lemonway Verify-by-Fetch: Refund transaction ${notif.IdTransaction} not found`
      );
    }

    const isSuccess = tx.status === LEMONWAY_DIRECTKIT_TX_STATUS.SUCCEEDED;
    const isFailure =
      tx.status === LEMONWAY_DIRECTKIT_TX_STATUS.ERROR ||
      tx.status === LEMONWAY_DIRECTKIT_TX_STATUS.CANCELLED;
    const instructionId = extractCommentTag(tx.comment, "REFUND");

    canonical = canonicalProviderEventSchema.parse({
      eventId: notif.EventId ?? `lw_evt_ref_${tx.id}_st_${tx.status}`,
      eventType: isSuccess
        ? "refund.succeeded"
        : isFailure
          ? "refund.failed"
          : "refund.pending",
      environment: env,
      providerAccountId: tx.accountId,
      providerReference: `LW_REF_${tx.id}`,
      instructionId,
      amountCents: tx.debitAmount,
      currency: "EUR",
      failureReason: isFailure
        ? tx.errorMessage ??
          notif.FailureReason ??
          "Échec du remboursement Lemonway"
        : null,
      occurredAtIso: nowIso,
      settlementValueDateIso: nowIso.slice(0, 10),
    });
  } else {
    throw new Error(`Unsupported Lemonway NotifCategory: ${notif.NotifCategory}`);
  }

  const signedCanonicalRawBody = JSON.stringify(canonical);
  const signedCanonicalHeader = signWebhookWithKeyId({
    rawBody: signedCanonicalRawBody,
    secret: params.activeSecret,
    keyId: "lw-normalized",
  });

  return {
    canonicalEvent: canonical,
    signedCanonicalRawBody,
    signedCanonicalHeader,
    rawNotification: notif,
    authMethod,
  };
}
