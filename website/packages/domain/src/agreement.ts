import { type FeeBearer } from "./pricing";
import { type FundingMode, validateMilestoneAmounts } from "./funding";

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
  0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(n: number, x: number): number {
  return (x >>> n) | (x << (32 - n));
}

function sha256HexSync(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const w15 = w[i - 15]!;
      const w2 = w[i - 2]!;
      const s0 = rotr(7, w15) ^ rotr(18, w15) ^ (w15 >>> 3);
      const s1 = rotr(17, w2) ^ rotr(19, w2) ^ (w2 >>> 10);
      w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i]! + w[i]!) >>> 0;
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((v) => v.toString(16).padStart(8, "0"))
    .join("");
}

export interface AgreementMilestoneSnapshot {
  orderIndex: number;
  label: string;
  description: string;
  amountCents: number;
  dueRule: string;
  dueDate: string | null;
  acceptanceCriteria: string[];
}

export interface FreelancerBusinessSnapshot {
  displayName: string;
  businessName: string;
  siret: string;
  email: string;
  address: string;
}

export interface ClientSnapshot {
  name: string;
  companyName: string;
  email: string;
}

export interface AgreementVersionSnapshot {
  versionNumber: number;
  projectTitle: string;
  projectDescription: string;
  deliverableScope: string;
  currency: "EUR";
  totalAmountCents: number;
  fundingMode: FundingMode;
  depositBps: number;
  feeBearer: FeeBearer;
  freelancerSnapshot: FreelancerBusinessSnapshot;
  clientSnapshot: ClientSnapshot;
  milestones: AgreementMilestoneSnapshot[];
}

export interface ClientAcceptanceRecord {
  versionNumber: number;
  contentHash: string;
  acceptedByName: string;
  acceptedByEmail: string;
  acceptedAtIso: string;
  locale: "fr" | "en";
  acceptanceTextVersion: string;
  userAgentSummary: string;
  snapshot: AgreementVersionSnapshot;
}

export const ACCEPTANCE_TEXT_VERSION = "stage1-client-acceptance-v1";

/**
 * Produces a canonical SHA-256 hash of an agreement version snapshot.
 */
export function computeAgreementCanonicalHash(
  snapshot: AgreementVersionSnapshot
): string {
  const normalized = {
    versionNumber: snapshot.versionNumber,
    projectTitle: snapshot.projectTitle.trim(),
    projectDescription: snapshot.projectDescription.trim(),
    deliverableScope: snapshot.deliverableScope.trim(),
    currency: snapshot.currency,
    totalAmountCents: snapshot.totalAmountCents,
    fundingMode: snapshot.fundingMode,
    depositBps: snapshot.depositBps,
    feeBearer: snapshot.feeBearer,
    freelancerSnapshot: {
      displayName: snapshot.freelancerSnapshot.displayName.trim(),
      businessName: snapshot.freelancerSnapshot.businessName.trim(),
      siret: snapshot.freelancerSnapshot.siret.trim(),
      email: snapshot.freelancerSnapshot.email.trim().toLowerCase(),
      address: snapshot.freelancerSnapshot.address.trim(),
    },
    clientSnapshot: {
      name: snapshot.clientSnapshot.name.trim(),
      companyName: snapshot.clientSnapshot.companyName.trim(),
      email: snapshot.clientSnapshot.email.trim().toLowerCase(),
    },
    milestones: [...snapshot.milestones]
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map((m) => ({
        orderIndex: m.orderIndex,
        label: m.label.trim(),
        description: m.description.trim(),
        amountCents: m.amountCents,
        dueRule: m.dueRule.trim(),
        dueDate: m.dueDate ?? null,
        acceptanceCriteria: m.acceptanceCriteria.map((c) => c.trim()),
      })),
  };

  return sha256HexSync(JSON.stringify(normalized));
}

/**
 * Validates an agreement snapshot for internal consistency.
 */
export function validateAgreementSnapshot(
  snapshot: AgreementVersionSnapshot
): void {
  if (!snapshot.projectTitle.trim()) {
    throw new Error("Project title is required");
  }
  if (!snapshot.deliverableScope.trim()) {
    throw new Error("Deliverable scope is required");
  }
  if (snapshot.currency !== "EUR") {
    throw new Error("Stage 1 only supports EUR currency");
  }
  validateMilestoneAmounts(
    snapshot.totalAmountCents,
    snapshot.milestones.map((m) => m.amountCents)
  );
  for (const m of snapshot.milestones) {
    if (!m.label.trim()) {
      throw new Error(`Milestone ${m.orderIndex} requires a label`);
    }
    if (
      !Array.isArray(m.acceptanceCriteria) ||
      m.acceptanceCriteria.filter((c) => c.trim().length > 0).length === 0
    ) {
      throw new Error(
        `Milestone ${m.orderIndex} ("${m.label}") requires at least one binary acceptance criterion`
      );
    }
  }
}

/**
 * Determines whether proposed changes to an agreement require creating a new version
 * and invalidating prior client acceptance (requiring re-acceptance).
 * Changing scope, amounts, milestones, funding mode, or acceptance criteria after acceptance
 * always creates a new version (`versionNumber + 1`) and never mutates the accepted snapshot.
 */
export function requiresAgreementReversioning(
  currentSnapshot: AgreementVersionSnapshot,
  proposed: Omit<AgreementVersionSnapshot, "versionNumber">
): boolean {
  const currentComparable = {
    ...currentSnapshot,
    versionNumber: 0,
  };
  const proposedComparable: AgreementVersionSnapshot = {
    ...proposed,
    versionNumber: 0,
  };
  return (
    computeAgreementCanonicalHash(currentComparable) !==
    computeAgreementCanonicalHash(proposedComparable)
  );
}
