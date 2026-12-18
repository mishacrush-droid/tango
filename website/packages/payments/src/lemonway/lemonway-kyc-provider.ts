import type { ExtendedKycStatus } from "@tango/domain";
import type { KycAccountSnapshot, KycProvider } from "../stage2-contracts";
import { LemonwayRestV2Client } from "./lemonway-client";
import { deriveLemonwayFreelancerWalletId } from "./lemonway-payment-adapter";
import {
  LEMONWAY_ACCOUNT_STATUS,
  LEMONWAY_IBAN_STATUS,
  type LemonwayAccount,
  type LemonwayPayoutIban,
} from "./lemonway-types";

export interface LemonwayExtendedKycSnapshot extends KycAccountSnapshot {
  activeIbanId: number | null;
  maskedIban: string | null;
  ibanStatus: number | null;
}

export function mapLemonwayAccountToKycStatus(
  account: LemonwayAccount,
  ibans: readonly LemonwayPayoutIban[]
): {
  status: ExtendedKycStatus;
  requirements: string[];
  reasonCodes: string[];
  canAcceptClientFunding: boolean;
  canReceiveFreelancerPayout: boolean;
  activeIban: LemonwayPayoutIban | null;
} {
  const activeIban =
    ibans.find((i) => i.status === LEMONWAY_IBAN_STATUS.ACTIVATED_FOR_PAYOUT) ??
    null;
  const pendingIban =
    ibans.find((i) => i.status === LEMONWAY_IBAN_STATUS.WAITING_VALIDATION) ??
    null;

  if (account.isBlocked || account.status === LEMONWAY_ACCOUNT_STATUS.BLOCKED_OR_CLOSED) {
    return {
      status: "SUSPENDED",
      requirements: ["CONTACT_COMPLIANCE_OPS"],
      reasonCodes: ["LEMONWAY_ACCOUNT_BLOCKED_STATUS_12"],
      canAcceptClientFunding: false,
      canReceiveFreelancerPayout: false,
      activeIban: null,
    };
  }

  if (account.status === LEMONWAY_ACCOUNT_STATUS.KYC_REJECTED) {
    return {
      status: "REJECTED",
      requirements: ["IDENTITY_DOCUMENT", "KBIS_OR_INSEE_EXTRACT"],
      reasonCodes: ["LEMONWAY_KYC_REJECTED_STATUS_3"],
      canAcceptClientFunding: false,
      canReceiveFreelancerPayout: false,
      activeIban: null,
    };
  }

  if (account.status === LEMONWAY_ACCOUNT_STATUS.KYC_PENDING_REVIEW) {
    return {
      status: "PENDING",
      requirements: activeIban ? [] : ["RIB_SEPA_PAYOUT_IBAN"],
      reasonCodes: [],
      canAcceptClientFunding: false,
      canReceiveFreelancerPayout: false,
      activeIban,
    };
  }

  if (account.status === LEMONWAY_ACCOUNT_STATUS.KYC_2_VERIFIED) {
    if (!activeIban) {
      return {
        status: "PAYOUT_DISABLED",
        requirements: ["RIB_SEPA_PAYOUT_IBAN"],
        reasonCodes: [
          pendingIban
            ? "LEMONWAY_IBAN_PENDING_STATUS_4"
            : "LEMONWAY_NO_PAYOUT_IBAN_LINKED",
        ],
        canAcceptClientFunding: true,
        canReceiveFreelancerPayout: false,
        activeIban: null,
      };
    }
    return {
      status: "VERIFIED",
      requirements: [],
      reasonCodes: [],
      canAcceptClientFunding: true,
      canReceiveFreelancerPayout: true,
      activeIban,
    };
  }

  return {
    status: "REQUIRES_INPUT",
    requirements: [
      "KBIS_OR_INSEE_EXTRACT",
      "BENEFICIAL_OWNER_ID",
      "RIB_SEPA_PAYOUT_IBAN",
    ],
    reasonCodes: [`LEMONWAY_ACCOUNT_STATUS_${account.status}`],
    canAcceptClientFunding: false,
    canReceiveFreelancerPayout: false,
    activeIban: null,
  };
}

export class LemonwaySandboxKycProvider implements KycProvider {
  public readonly providerName = "lemonway-kyc-v2";

  constructor(public readonly client: LemonwayRestV2Client) {}

  async createHostedOnboardingSession(params: {
    userId: string;
    businessSiret: string;
    returnUrl: string;
    email?: string;
    displayName?: string;
    companyName?: string;
    legalForm?: "MICRO_ENTREPRENEUR" | "EI" | "SOCIETE";
    psuIp?: string;
    psuUserAgent?: string;
  }) {
    const email = params.email?.trim();
    if (!email) {
      throw new Error(
        "Freelancer email is required to initialize Lemonway hosted KYC/KYB onboarding"
      );
    }

    const providerAccountId = deriveLemonwayFreelancerWalletId(params.userId);
    const isIndividual =
      params.legalForm === "MICRO_ENTREPRENEUR" || params.legalForm === "EI";

    let onboarding;
    if (isIndividual) {
      await this.client.ensureIndividualBeneficiaryAccount({
        accountId: providerAccountId,
        email,
        displayName: params.displayName ?? "Freelance Tango",
        siret: params.businessSiret,
        psuIp: params.psuIp,
        psuUserAgent: params.psuUserAgent,
      });

      onboarding = await this.client.createIndividualHostedOnboarding({
        accountId: providerAccountId,
        email,
        displayName: params.displayName ?? "Freelance Tango",
        siret: params.businessSiret,
        returnUrl: params.returnUrl,
        psuIp: params.psuIp,
        psuUserAgent: params.psuUserAgent,
      });
    } else {
      await this.client.ensureLegalBeneficiaryAccount({
        accountId: providerAccountId,
        email,
        displayName: params.displayName ?? "Freelance Tango",
        companyName: params.companyName ?? "Activité Indépendante",
        siret: params.businessSiret,
      });

      onboarding = await this.client.createCompanyHostedOnboarding({
        accountId: providerAccountId,
        email,
        companyName: params.companyName ?? "Activité Indépendante",
        siret: params.businessSiret,
        returnUrl: params.returnUrl,
      });
    }

    return {
      providerAccountId,
      verificationSessionId: onboarding.onboardingId,
      hostedOnboardingUrl: onboarding.onboardingUrl,
      status: "REQUIRES_INPUT" as const,
    };
  }

  async retrieveAccountCapabilities(params: {
    providerAccountId: string;
  }): Promise<LemonwayExtendedKycSnapshot> {
    const nowIso = new Date().toISOString();
    const account = await this.client.getAccount(params.providerAccountId);
    if (!account) {
      return {
        providerAccountId: params.providerAccountId,
        verificationSessionId: null,
        status: "NOT_STARTED",
        requirements: [
          "KBIS_OR_INSEE_EXTRACT",
          "BENEFICIAL_OWNER_ID",
          "RIB_SEPA_PAYOUT_IBAN",
        ],
        reasonCodes: [],
        canAcceptClientFunding: false,
        canReceiveFreelancerPayout: false,
        verifiedAtIso: null,
        expiresAtIso: null,
        retrievedAtIso: nowIso,
        activeIbanId: null,
        maskedIban: null,
        ibanStatus: null,
      };
    }

    const ibans = await this.client.getPayoutIbans(params.providerAccountId);
    const mapped = mapLemonwayAccountToKycStatus(account, ibans);
    const firstIban = mapped.activeIban ?? ibans[0] ?? null;

    return {
      providerAccountId: params.providerAccountId,
      verificationSessionId: null,
      status: mapped.status,
      requirements: mapped.requirements,
      reasonCodes: mapped.reasonCodes,
      canAcceptClientFunding: mapped.canAcceptClientFunding,
      canReceiveFreelancerPayout: mapped.canReceiveFreelancerPayout,
      verifiedAtIso: mapped.status === "VERIFIED" ? nowIso : null,
      expiresAtIso: null,
      retrievedAtIso: nowIso,
      activeIbanId: firstIban?.id ?? null,
      maskedIban: firstIban?.iban ?? null,
      ibanStatus: firstIban?.status ?? null,
    };
  }
}
