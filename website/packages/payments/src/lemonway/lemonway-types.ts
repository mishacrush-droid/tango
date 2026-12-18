import { z } from "zod";

/**
 * Lemonway DirectKit REST API v2 Typed Contracts & Zod Schemas.
 * Reference: https://documentation.lemonway.com/reference/getting-started-with-your-api
 * All monetary amounts in Lemonway REST API v2 are expressed in integer minor units (EUR cents).
 */

export const LEMONWAY_DIRECTKIT_TX_STATUS = {
  PENDING_OR_WAITING: 0,
  SUCCEEDED: 3,
  ERROR: 4,
  CANCELLED: 6,
  WAITING_FINALIZATION_OR_3DS: 16,
} as const;

export const LEMONWAY_ACCOUNT_STATUS = {
  REGISTERED_INCOMPLETE: 2,
  KYC_REJECTED: 3,
  KYC_PENDING_REVIEW: 5,
  KYC_2_VERIFIED: 6,
  BLOCKED_OR_CLOSED: 12,
} as const;

export const LEMONWAY_IBAN_STATUS = {
  WAITING_VALIDATION: 4,
  ACTIVATED_FOR_PAYOUT: 5,
  REJECTED_OR_DISABLED: 8,
} as const;

export const LEMONWAY_NOTIF_CATEGORY = {
  KYC_DOCUMENT_CHANGE: 8,
  ACCOUNT_STATUS_CHANGE: 9,
  MONEYIN_BANKWIRE: 10,
  MONEYIN_SDD: 11,
  MONEYOUT_STATUS: 13,
  P2P_TRANSFER: 14,
  MONEYIN_CHARGEBACK: 17,
  MONEYIN_SCT_RECALL: 18,
  MONEYIN_CARD: 22,
  MONEYIN_REFUND: 42,
} as const;

export type LemonwayInstructionLegKind =
  | "P2P_NET_PRINCIPAL"
  | "P2P_PLATFORM_FEE"
  | "MONEY_OUT_PAYOUT"
  | "REFUND_SOURCE"
  | "P2P_PSP_FEE_RECOVERY";

export type LemonwayInstructionLegStatus =
  | "PENDING"
  | "SUCCEEDED"
  | "FAILED"
  | "UNKNOWN_OUTCOME";

export interface LemonwayInstructionLegRecord {
  id: string;
  instructionId: string;
  sequestreId: string;
  legKind: LemonwayInstructionLegKind;
  idempotencyKey: string;
  amountCents: number;
  sourceAccountId: string | null;
  destinationAccountId: string | null;
  providerLegRef: string | null;
  status: LemonwayInstructionLegStatus;
  failureMessage: string | null;
}

export interface LemonwayInstructionLegStore {
  getLeg(
    instructionId: string,
    legKind: LemonwayInstructionLegKind
  ): Promise<LemonwayInstructionLegRecord | null>;
  upsertLeg(leg: {
    instructionId: string;
    sequestreId: string;
    legKind: LemonwayInstructionLegKind;
    idempotencyKey: string;
    amountCents: number;
    sourceAccountId?: string | null;
    destinationAccountId?: string | null;
    providerLegRef?: string | null;
    status: LemonwayInstructionLegStatus;
    failureMessage?: string | null;
  }): Promise<LemonwayInstructionLegRecord>;
}

export const lemonwayOAuthTokenResponseSchema = z.object({
  access_token: z.string().min(1),
  token_type: z.string().default("Bearer"),
  expires_in: z.number().int().positive().default(5_184_000),
});

export type LemonwayOAuthTokenResponse = z.infer<
  typeof lemonwayOAuthTokenResponseSchema
>;

export const lemonwayAccountSchema = z.object({
  id: z.string().min(1),
  internalId: z.number().int().optional(),
  email: z.string().optional(),
  status: z.number().int(),
  accountType: z.number().int().default(0),
  isBlocked: z.boolean().default(false),
  balance: z.number().int().default(0),
  companyName: z.string().nullable().optional(),
  siret: z.string().nullable().optional(),
});

export type LemonwayAccount = z.infer<typeof lemonwayAccountSchema>;

export const lemonwayAccountEnvelopeSchema = z.object({
  account: lemonwayAccountSchema,
});

export const lemonwayHostedOnboardingResponseSchema = z.object({
  onboardingId: z.string().min(1),
  onboardingUrl: z.string().min(1),
  resumeUrl: z.string().optional(),
  accountId: z.string().min(1),
  status: z.enum(["CREATED", "IN_PROGRESS", "VERIFIED", "REJECTED"]).default("CREATED"),
});

export type LemonwayHostedOnboardingResponse = z.infer<
  typeof lemonwayHostedOnboardingResponseSchema
>;

export const lemonwayCardWebInitResponseSchema = z.object({
  webKitToken: z.string().min(1),
  transactionId: z.number().int().positive(),
  accountId: z.string().min(1).optional(),
  totalAmount: z.number().int().nonnegative().optional(),
});

export type LemonwayCardWebInitResponse = z.infer<
  typeof lemonwayCardWebInitResponseSchema
>;

export const lemonwayVirtualIbanResponseSchema = z.object({
  id: z.number().int().positive(),
  iban: z.string().min(14),
  bic: z.string().min(8),
  holder: z.string().min(1),
  domiciliation: z.string().min(1),
  status: z.number().int().default(5),
  wallet: z.string().min(1).optional(),
  reconciliationCode: z.string().optional(),
});

export type LemonwayVirtualIbanResponse = z.infer<
  typeof lemonwayVirtualIbanResponseSchema
>;

export const lemonwayMoneyInTransactionSchema = z.object({
  id: z.number().int().positive(),
  method: z.number().int().default(0), // 0 = Card, 1 = Bankwire, 14 = SDD
  status: z.number().int(),
  accountId: z.string().min(1),
  creditAmount: z.number().int().nonnegative(),
  commissionAmount: z.number().int().nonnegative().default(0),
  pspFeeCents: z.number().int().nonnegative().default(0),
  comment: z.string().default(""),
  webKitToken: z.string().nullable().optional(),
  errorCode: z.string().nullable().optional(),
  errorMessage: z.string().nullable().optional(),
  date: z.number().int(),
});

export type LemonwayMoneyInTransaction = z.infer<
  typeof lemonwayMoneyInTransactionSchema
>;

export const lemonwayMoneyInsQueryResponseSchema = z.object({
  transactions: z.object({
    value: z.array(lemonwayMoneyInTransactionSchema),
  }),
});

export const lemonwayP2pTransactionSchema = z.object({
  id: z.number().int().positive(),
  status: z.number().int(),
  debitAccountId: z.string().min(1),
  creditAccountId: z.string().min(1),
  debitAmount: z.number().int().nonnegative(),
  creditAmount: z.number().int().nonnegative(),
  comment: z.string().default(""),
  date: z.number().int(),
});

export type LemonwayP2pTransaction = z.infer<typeof lemonwayP2pTransactionSchema>;

export const lemonwayP2pResponseSchema = z.object({
  transaction: lemonwayP2pTransactionSchema,
});

export type LemonwayP2pResponse = z.infer<typeof lemonwayP2pResponseSchema>;

export const lemonwayP2pQueryResponseSchema = z.object({
  transactions: z.object({
    value: z.array(lemonwayP2pTransactionSchema),
  }),
});

export const lemonwayPayoutIbanSchema = z.object({
  id: z.number().int().positive(),
  status: z.number().int(),
  iban: z.string().min(8), // Masked or formatted IBAN returned by Lemonway
  bic: z.string().default("BNPAFRPPXXX"),
  holder: z.string().default(""),
  comment: z.string().optional(),
});

export type LemonwayPayoutIban = z.infer<typeof lemonwayPayoutIbanSchema>;

export const lemonwayGetIbansResponseSchema = z.object({
  ibans: z.array(lemonwayPayoutIbanSchema),
});

export const lemonwayMoneyOutTransactionSchema = z.object({
  id: z.number().int().positive(),
  status: z.number().int(),
  accountId: z.string().min(1),
  ibanId: z.number().int().positive(),
  debitAmount: z.number().int().nonnegative(),
  commissionAmount: z.number().int().nonnegative().default(0),
  comment: z.string().default(""),
  errorCode: z.string().nullable().optional(),
  errorMessage: z.string().nullable().optional(),
  date: z.number().int(),
});

export type LemonwayMoneyOutTransaction = z.infer<
  typeof lemonwayMoneyOutTransactionSchema
>;

export const lemonwayMoneyOutResponseSchema = z.object({
  transaction: lemonwayMoneyOutTransactionSchema,
});

export type LemonwayMoneyOutResponse = z.infer<
  typeof lemonwayMoneyOutResponseSchema
>;

export const lemonwayMoneyOutsQueryResponseSchema = z.object({
  transactions: z.object({
    value: z.array(lemonwayMoneyOutTransactionSchema),
  }),
});

export const lemonwayRefundTransactionSchema = z.object({
  id: z.number().int().positive(),
  status: z.number().int(),
  accountId: z.string().min(1),
  debitAmount: z.number().int().nonnegative(),
  linkedTransactionId: z.number().int().positive(),
  comment: z.string().default(""),
  errorCode: z.string().nullable().optional(),
  errorMessage: z.string().nullable().optional(),
  date: z.number().int(),
});

export type LemonwayRefundTransaction = z.infer<
  typeof lemonwayRefundTransactionSchema
>;

export const lemonwayRefundResponseSchema = z.object({
  transaction: lemonwayRefundTransactionSchema,
});

export type LemonwayRefundResponse = z.infer<
  typeof lemonwayRefundResponseSchema
>;

export const lemonwayRefundsQueryResponseSchema = z.object({
  transactions: z.object({
    value: z.array(lemonwayRefundTransactionSchema),
  }),
});

export const lemonwayV2WebhookPayloadSchema = z.object({
  EventId: z.string().min(1).optional(),
  NotifCategory: z.coerce.number().int(),
  IdTransaction: z.coerce.number().int().optional(),
  ExtId: z.string().optional(),
  AccountId: z.string().optional(),
  Status: z.coerce.number().int().optional(),
  Amount: z.union([z.string(), z.number()]).optional(),
  Comment: z.string().optional(),
  FailureReason: z.string().nullable().optional(),
  Date: z.union([z.string(), z.number()]).optional(),
});

export type LemonwayV2WebhookPayload = z.infer<
  typeof lemonwayV2WebhookPayloadSchema
>;
