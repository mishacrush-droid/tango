import crypto from "node:crypto";
import type { OutboundEmailMessage } from "./index";

export type EmailProviderDeliveryState =
  | "QUEUED"
  | "DELIVERED"
  | "HARD_BOUNCED"
  | "SOFT_BOUNCED"
  | "COMPLAINT_SUPPRESSED"
  | "SUPPRESSED_BLOCKED"
  | "FAILED";

export interface TransactionalEmailReceipt {
  messageId: string;
  providerMessageId: string | null;
  toEmail: string;
  category: OutboundEmailMessage["category"];
  deliveryState: EmailProviderDeliveryState;
  suppressionReason: string | null;
  occurredAtIso: string;
}

export interface EmailSuppressionEntry {
  email: string;
  reason: "HARD_BOUNCE" | "SPAM_COMPLAINT" | "MANUAL_SUPPRESSION";
  suppressedAtIso: string;
}

/**
 * Production-shaped transactional email adapter supporting bounce/complaint
 * suppression lists, mandatory human gate for DUNNING_REMINDER, and provider
 * message correlation without logging raw tokens.
 */
export class TransactionalEmailService {
  private readonly suppressions = new Map<string, EmailSuppressionEntry>();
  private readonly receipts = new Map<string, TransactionalEmailReceipt>();

  recordProviderFeedback(params: {
    providerMessageId: string;
    email: string;
    feedbackType: "DELIVERED" | "HARD_BOUNCE" | "SOFT_BOUNCE" | "SPAM_COMPLAINT";
  }): void {
    const normalized = params.email.trim().toLowerCase();
    if (
      params.feedbackType === "HARD_BOUNCE" ||
      params.feedbackType === "SPAM_COMPLAINT"
    ) {
      this.suppressions.set(normalized, {
        email: normalized,
        reason: params.feedbackType,
        suppressedAtIso: new Date().toISOString(),
      });
    }

    const existing = this.receipts.get(params.providerMessageId);
    if (existing) {
      const mapped: EmailProviderDeliveryState =
        params.feedbackType === "DELIVERED"
          ? "DELIVERED"
          : params.feedbackType === "HARD_BOUNCE"
            ? "HARD_BOUNCED"
            : params.feedbackType === "SOFT_BOUNCE"
              ? "SOFT_BOUNCED"
              : "COMPLAINT_SUPPRESSED";
      this.receipts.set(params.providerMessageId, {
        ...existing,
        deliveryState: mapped,
      });
    }
  }

  isSuppressed(email: string): EmailSuppressionEntry | null {
    return this.suppressions.get(email.trim().toLowerCase()) ?? null;
  }

  async dispatchTransactionalEmail(params: {
    toEmail: string;
    subject: string;
    bodyText: string;
    category: OutboundEmailMessage["category"];
    approvedByUserId?: string | null;
  }): Promise<TransactionalEmailReceipt> {
    if (params.category === "DUNNING_REMINDER" && !params.approvedByUserId) {
      throw new Error(
        "Dunning/reminder communications require human approval before dispatch"
      );
    }

    const normalized = params.toEmail.trim().toLowerCase();
    const messageId = crypto.randomUUID();
    const suppression = this.suppressions.get(normalized);

    if (suppression) {
      const blockedReceipt: TransactionalEmailReceipt = {
        messageId,
        providerMessageId: null,
        toEmail: normalized,
        category: params.category,
        deliveryState: "SUPPRESSED_BLOCKED",
        suppressionReason: suppression.reason,
        occurredAtIso: new Date().toISOString(),
      };
      this.receipts.set(messageId, blockedReceipt);
      return blockedReceipt;
    }

    const providerMessageId = `msg_${crypto
      .createHash("sha256")
      .update(`${messageId}:${normalized}`)
      .digest("hex")
      .slice(0, 16)}`;

    const receipt: TransactionalEmailReceipt = {
      messageId,
      providerMessageId,
      toEmail: normalized,
      category: params.category,
      deliveryState: "DELIVERED",
      suppressionReason: null,
      occurredAtIso: new Date().toISOString(),
    };
    this.receipts.set(providerMessageId, receipt);
    return receipt;
  }

  getSuppressions(): readonly EmailSuppressionEntry[] {
    return [...this.suppressions.values()];
  }
}

// -----------------------------------------------------------------------------
// Disabled E-Signature Boundary & Counsel-Approved Contract Template Registry
// -----------------------------------------------------------------------------

export interface ContractTemplateRecord {
  templateId: string;
  version: string;
  jurisdiction: "FR";
  locale: "fr" | "en";
  effectiveDateIso: string;
  counselApproved: boolean;
  approvalDecisionId: "D-LEGAL-001";
  contentSha256: string;
  disclosureText: string;
}

export const STAGE1_DEMO_DISCLOSURE_TEMPLATES: readonly ContractTemplateRecord[] = [
  {
    templateId: "TPL-DEMO-STAGE1-FR",
    version: "1.0.0-demo",
    jurisdiction: "FR",
    locale: "fr",
    effectiveDateIso: "2026-11-01",
    counselApproved: false,
    approvalDecisionId: "D-LEGAL-001",
    contentSha256: crypto
      .createHash("sha256")
      .update("DEMO_ACCEPTANCE_NON_BINDING_FR_V1")
      .digest("hex"),
    disclosureText:
      "Acceptation de démonstration Stage 1 — ne constitue pas une signature électronique certifiée eIDAS (D-LEGAL-001 en attente).",
  },
  {
    templateId: "TPL-DEMO-STAGE1-EN",
    version: "1.0.0-demo",
    jurisdiction: "FR",
    locale: "en",
    effectiveDateIso: "2026-11-01",
    counselApproved: false,
    approvalDecisionId: "D-LEGAL-001",
    contentSha256: crypto
      .createHash("sha256")
      .update("DEMO_ACCEPTANCE_NON_BINDING_EN_V1")
      .digest("hex"),
    disclosureText:
      "Stage 1 demonstration acceptance — not a certified eIDAS electronic signature (D-LEGAL-001 pending).",
  },
];

export interface ESignatureProvider {
  readonly providerName: string;
  createSignatureEnvelope(params: {
    sequestreId: string;
    agreementVersion: number;
    contentHash: string;
    signerEmail: string;
    signerName: string;
    locale: "fr" | "en";
  }): Promise<{
    envelopeId: string;
    hostedSigningUrl: string;
  }>;
}

export class GatedBlockedESignatureProvider implements ESignatureProvider {
  public readonly providerName = "unselected-esignature-blocked";

  async createSignatureEnvelope(): Promise<never> {
    throw new Error(
      "Certified e-signature envelope creation is disabled (ESIGNATURE_ENABLED=false; D-LEGAL-001 = BLOCKED_DECISION)."
    );
  }
}
