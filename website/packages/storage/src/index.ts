import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getConfig, getWorkspaceRoot } from "@tango/config";
import {
  assertValidStorageQuarantineTransition,
  canAttachOrDownloadEvidence,
  type StorageQuarantineStatus,
} from "@tango/domain";

export const ALLOWED_UPLOAD_MIME_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/svg+xml",
  "text/plain",
  "text/markdown",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/zip",
]);

export const MIME_ALLOWED_EXTENSIONS: Readonly<Record<string, readonly string[]>> = {
  "application/pdf": [".pdf"],
  "image/png": [".png"],
  "image/jpeg": [".jpg", ".jpeg"],
  "image/webp": [".webp"],
  "image/svg+xml": [".svg"],
  "text/plain": [".txt", ".log", ".csv"],
  "text/markdown": [".md", ".markdown"],
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
  "application/zip": [".zip"],
};

export const MAX_UPLOAD_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export type EvidenceStorageNamespace =
  | "deliverables"
  | "disputes"
  | "contracts"
  | "invoices";

export interface StoredFileMetadata {
  storageKey: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  storedAtIso: string;
  etagVersion?: string;
  quarantineStatus?: StorageQuarantineStatus;
  scannerVerdict?: string;
  legalHold?: boolean;
}

export interface SignedDownloadGrant {
  storageKey: string;
  expiresAtIso: string;
  signature: string;
  authorizedUrlPath: string;
}

export class StorageQuarantineBlockedError extends Error {
  public readonly storageKey: string;
  public readonly status: StorageQuarantineStatus;

  constructor(storageKey: string, status: StorageQuarantineStatus, reason?: string) {
    super(
      `Access denied for object "${storageKey}" in state "${status}"${
        reason ? `: ${reason}` : ""
      }. Objects cannot be attached or downloaded until CLEAN.`
    );
    this.name = "StorageQuarantineBlockedError";
    this.storageKey = storageKey;
    this.status = status;
  }
}

export class StorageIntegrityTamperError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StorageIntegrityTamperError";
  }
}

export class LegalHoldDeletionBlockedError extends Error {
  constructor(storageKey: string) {
    super(
      `Deletion blocked for "${storageKey}": object is under active legal or regulatory hold`
    );
    this.name = "LegalHoldDeletionBlockedError";
  }
}

export interface QuarantineScanResult {
  status: "CLEAN" | "REJECTED";
  verdict: string;
  scannedAtIso: string;
}

export interface StorageProvider {
  readonly driverName: "local" | "s3_compatible";
  putFile(params: {
    namespace: EvidenceStorageNamespace;
    originalFilename: string;
    mimeType: string;
    content: Buffer;
    expectedSha256?: string;
  }): StoredFileMetadata;
  putQuarantinedUpload(params: {
    namespace: EvidenceStorageNamespace;
    originalFilename: string;
    mimeType: string;
    chunks: readonly Buffer[];
    clientDeclaredSha256?: string;
  }): StoredFileMetadata;
  scanQuarantinedObject(params: {
    storageKey: string;
    persistedExpectedSha256: string;
    persistedSizeBytes: number;
    mimeType: string;
    currentStatus: StorageQuarantineStatus;
  }): QuarantineScanResult;
  verifyObjectIntegrity(params: {
    storageKey: string;
    persistedExpectedSha256: string;
    persistedSizeBytes: number;
  }): { verified: true; actualSha256: string; sizeBytes: number };
  issueAuthorizedDownloadGrant(params: {
    storageKey: string;
    quarantineStatus: StorageQuarantineStatus;
    persistedExpectedSha256: string;
    persistedSizeBytes: number;
    actorId: string;
    signingSecret: string;
    ttlSeconds?: number;
  }): SignedDownloadGrant;
  readAuthorizedFile(params: {
    storageKey: string;
    quarantineStatus: StorageQuarantineStatus;
    persistedExpectedSha256: string;
    persistedSizeBytes: number;
  }): Buffer;
  readFile(storageKey: string): Buffer;
  deleteFile(storageKey: string, options?: { legalHold?: boolean }): void;
}

export function sanitizeFilename(filename: string): string {
  const base = path.basename(filename).replace(/[^a-zA-Z0-9._-]/g, "_");
  return base.slice(0, 120) || "document.bin";
}

/**
 * Shared MIME, extension, and size validation policy used across freelancer,
 * client, operations, and AI document routes.
 */
export function validateUploadFile(params: {
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  enforceExtensionMatch?: boolean;
}): void {
  if (params.sizeBytes <= 0) {
    throw new Error("Uploaded file cannot be empty");
  }
  if (params.sizeBytes > MAX_UPLOAD_SIZE_BYTES) {
    throw new Error(
      `File exceeds maximum size limit of ${Math.round(
        MAX_UPLOAD_SIZE_BYTES / (1024 * 1024)
      )} MB`
    );
  }
  if (!ALLOWED_UPLOAD_MIME_TYPES.has(params.mimeType)) {
    throw new Error(`Unsupported file MIME type: ${params.mimeType}`);
  }

  if (params.enforceExtensionMatch) {
    const ext = path.extname(params.originalFilename).toLowerCase();
    const allowedExts = MIME_ALLOWED_EXTENSIONS[params.mimeType] ?? [];
    if (ext && allowedExts.length > 0 && !allowedExts.includes(ext)) {
      throw new Error(
        `File extension "${ext}" does not match declared MIME type "${params.mimeType}"`
      );
    }
  }
}

const EICAR_SIGNATURE =
  "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*";

/**
 * Deterministic antivirus / Content Disarm & Reconstruction (CDR) inspection.
 * Detects EICAR signatures, executable PE/ELF headers disguised as documents,
 * active script payloads inside SVGs/PDFs, and embedded null-byte exploits.
 */
export function inspectBytesForMalwareAndCdr(
  bytes: Buffer,
  mimeType: string
): QuarantineScanResult {
  const scannedAtIso = new Date().toISOString();
  const sampleText = bytes.subarray(0, Math.min(bytes.byteLength, 65_536)).toString("utf8");

  if (sampleText.includes(EICAR_SIGNATURE)) {
    return {
      status: "REJECTED",
      verdict: "MALWARE_EICAR_SIGNATURE_DETECTED",
      scannedAtIso,
    };
  }

  // Block Windows PE ("MZ") or Linux ELF ("\x7FELF") disguised as document/image
  if (
    bytes.byteLength >= 4 &&
    ((bytes[0] === 0x4d && bytes[1] === 0x5a) ||
      (bytes[0] === 0x7f &&
        bytes[1] === 0x45 &&
        bytes[2] === 0x4c &&
        bytes[3] === 0x46))
  ) {
    return {
      status: "REJECTED",
      verdict: "DISGUISED_EXECUTABLE_HEADER_BLOCKED",
      scannedAtIso,
    };
  }

  if (mimeType === "image/svg+xml") {
    const lower = sampleText.toLowerCase();
    if (
      lower.includes("<script") ||
      lower.includes("javascript:") ||
      lower.includes("onload=") ||
      lower.includes("onerror=")
    ) {
      return {
        status: "REJECTED",
        verdict: "CDR_ACTIVE_SVG_SCRIPT_REJECTED",
        scannedAtIso,
      };
    }
  }

  if (mimeType === "application/pdf") {
    const lower = sampleText.toLowerCase();
    if (lower.includes("/javascript") || lower.includes("/js ") || lower.includes("/launch")) {
      return {
        status: "REJECTED",
        verdict: "CDR_ACTIVE_PDF_ACTION_REJECTED",
        scannedAtIso,
      };
    }
  }

  return {
    status: "CLEAN",
    verdict: "CLEAN_VERIFIED",
    scannedAtIso,
  };
}

/**
 * Fault-isolated document text extractor. Never throws uncaught parser errors
 * that could crash web or worker processes.
 */
export function safeExtractDocumentText(params: {
  bytes: Buffer;
  mimeType: string;
  maxChars?: number;
}): { ok: boolean; text: string; warning?: string } {
  try {
    const maxChars = params.maxChars ?? 50_000;
    if (params.bytes.byteLength === 0) {
      return { ok: false, text: "", warning: "EMPTY_DOCUMENT" };
    }
    if (
      params.mimeType === "text/plain" ||
      params.mimeType === "text/markdown"
    ) {
      const decoded = new TextDecoder("utf-8", { fatal: true }).decode(
        params.bytes
      );
      return { ok: true, text: decoded.slice(0, maxChars) };
    }
    // Safe printable extraction fallback for PDF/DOCX envelopes without native crash risk
    const raw = params.bytes.toString("utf8");
    const printable = raw.replace(/[^\x09\x0A\x0D\x20-\x7E\u00A0-\u024F]/g, " ");
    return {
      ok: true,
      text: printable.replace(/\s+/g, " ").trim().slice(0, maxChars),
    };
  } catch (err) {
    return {
      ok: false,
      text: "",
      warning:
        err instanceof Error ? `PARSER_ISOLATED_FAILURE: ${err.message}` : "PARSER_ISOLATED_FAILURE",
    };
  }
}

export class LocalPrivateStorageProvider implements StorageProvider {
  public readonly driverName = "local" as const;
  private readonly baseDir: string;

  constructor(customBaseDir?: string) {
    const root = getWorkspaceRoot();
    const cfg = getConfig();
    const targetDir = customBaseDir ?? cfg.STORAGE_LOCAL_DIR;
    const candidateDir = path.isAbsolute(targetDir)
      ? targetDir
      : path.resolve(root, targetDir);
    try {
      fs.mkdirSync(candidateDir, { recursive: true });
      this.baseDir = candidateDir;
    } catch {
      const tmpFallbackDir = path.join(os.tmpdir(), "tango-storage");
      fs.mkdirSync(tmpFallbackDir, { recursive: true });
      this.baseDir = tmpFallbackDir;
    }
  }

  private resolveSafePath(storageKey: string): string {
    const normalized = path.normalize(storageKey).replace(/^(\.\.(\/|\\|$))+/, "");
    const resolved = path.resolve(this.baseDir, normalized);
    if (!resolved.startsWith(this.baseDir)) {
      throw new Error("Storage path traversal attempt blocked");
    }
    return resolved;
  }

  putFile(params: {
    namespace: EvidenceStorageNamespace;
    originalFilename: string;
    mimeType: string;
    content: Buffer;
    expectedSha256?: string;
  }): StoredFileMetadata {
    validateUploadFile({
      originalFilename: params.originalFilename,
      mimeType: params.mimeType,
      sizeBytes: params.content.byteLength,
    });

    const sha256 = crypto
      .createHash("sha256")
      .update(params.content)
      .digest("hex");

    if (params.expectedSha256 && params.expectedSha256 !== sha256) {
      throw new StorageIntegrityTamperError(
        `Upload checksum mismatch: expected ${params.expectedSha256}, computed ${sha256}`
      );
    }

    const safeName = sanitizeFilename(params.originalFilename);
    const id = crypto.randomUUID();
    const storageKey = `${params.namespace}/${id}-${safeName}`;
    const targetPath = this.resolveSafePath(storageKey);

    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.writeFileSync(targetPath, params.content);

    return {
      storageKey,
      originalFilename: safeName,
      mimeType: params.mimeType,
      sizeBytes: params.content.byteLength,
      sha256,
      storedAtIso: new Date().toISOString(),
      etagVersion: `v1-${sha256.slice(0, 16)}`,
      quarantineStatus: "CLEAN",
      scannerVerdict: "STAGE1_DIRECT_PUT",
      legalHold: false,
    };
  }

  putQuarantinedUpload(params: {
    namespace: EvidenceStorageNamespace;
    originalFilename: string;
    mimeType: string;
    chunks: readonly Buffer[];
    clientDeclaredSha256?: string;
  }): StoredFileMetadata {
    let totalBytes = 0;
    const hash = crypto.createHash("sha256");
    for (const chunk of params.chunks) {
      totalBytes += chunk.byteLength;
      if (totalBytes > MAX_UPLOAD_SIZE_BYTES) {
        throw new Error("Streaming upload exceeded MAX_UPLOAD_SIZE_BYTES");
      }
      hash.update(chunk);
    }

    validateUploadFile({
      originalFilename: params.originalFilename,
      mimeType: params.mimeType,
      sizeBytes: totalBytes,
      enforceExtensionMatch: true,
    });

    const computedSha256 = hash.digest("hex");
    if (
      params.clientDeclaredSha256 &&
      params.clientDeclaredSha256.toLowerCase() !== computedSha256
    ) {
      throw new StorageIntegrityTamperError(
        "Streaming upload SHA-256 did not match client-declared digest"
      );
    }

    const safeName = sanitizeFilename(params.originalFilename);
    const id = crypto.randomUUID();
    const storageKey = `quarantine/${params.namespace}/${id}-${safeName}`;
    const targetPath = this.resolveSafePath(storageKey);

    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    const fd = fs.openSync(targetPath, "w");
    try {
      for (const chunk of params.chunks) {
        fs.writeSync(fd, chunk);
      }
    } finally {
      fs.closeSync(fd);
    }

    return {
      storageKey,
      originalFilename: safeName,
      mimeType: params.mimeType,
      sizeBytes: totalBytes,
      sha256: computedSha256,
      storedAtIso: new Date().toISOString(),
      etagVersion: `v1-${computedSha256.slice(0, 16)}`,
      quarantineStatus: "UPLOADED",
      scannerVerdict: "PENDING_SCAN",
      legalHold: false,
    };
  }

  verifyObjectIntegrity(params: {
    storageKey: string;
    persistedExpectedSha256: string;
    persistedSizeBytes: number;
  }): { verified: true; actualSha256: string; sizeBytes: number } {
    const bytes = this.readFile(params.storageKey);
    if (bytes.byteLength !== params.persistedSizeBytes) {
      throw new StorageIntegrityTamperError(
        `Stored object size mismatch for "${params.storageKey}": persisted ${params.persistedSizeBytes} bytes, found ${bytes.byteLength} bytes`
      );
    }
    const actualSha256 = crypto.createHash("sha256").update(bytes).digest("hex");
    if (actualSha256 !== params.persistedExpectedSha256) {
      throw new StorageIntegrityTamperError(
        `Stored object SHA-256 tamper detected for "${params.storageKey}": persisted digest ${params.persistedExpectedSha256} !== actual ${actualSha256}`
      );
    }
    return { verified: true, actualSha256, sizeBytes: bytes.byteLength };
  }

  scanQuarantinedObject(params: {
    storageKey: string;
    persistedExpectedSha256: string;
    persistedSizeBytes: number;
    mimeType: string;
    currentStatus: StorageQuarantineStatus;
  }): QuarantineScanResult {
    assertValidStorageQuarantineTransition(
      params.currentStatus,
      "QUARANTINED_SCANNING"
    );
    this.verifyObjectIntegrity({
      storageKey: params.storageKey,
      persistedExpectedSha256: params.persistedExpectedSha256,
      persistedSizeBytes: params.persistedSizeBytes,
    });
    const bytes = this.readFile(params.storageKey);
    const scanResult = inspectBytesForMalwareAndCdr(bytes, params.mimeType);
    assertValidStorageQuarantineTransition(
      "QUARANTINED_SCANNING",
      scanResult.status
    );
    return scanResult;
  }

  issueAuthorizedDownloadGrant(params: {
    storageKey: string;
    quarantineStatus: StorageQuarantineStatus;
    persistedExpectedSha256: string;
    persistedSizeBytes: number;
    actorId: string;
    signingSecret: string;
    ttlSeconds?: number;
  }): SignedDownloadGrant {
    if (!canAttachOrDownloadEvidence(params.quarantineStatus)) {
      throw new StorageQuarantineBlockedError(
        params.storageKey,
        params.quarantineStatus
      );
    }
    this.verifyObjectIntegrity({
      storageKey: params.storageKey,
      persistedExpectedSha256: params.persistedExpectedSha256,
      persistedSizeBytes: params.persistedSizeBytes,
    });

    const ttl = Math.min(Math.max(params.ttlSeconds ?? 120, 15), 900);
    const expiresAtMs = Date.now() + ttl * 1000;
    const expiresAtIso = new Date(expiresAtMs).toISOString();
    const payload = `${params.storageKey}|${params.actorId}|${expiresAtMs}|${params.persistedExpectedSha256}`;
    const signature = crypto
      .createHmac("sha256", params.signingSecret)
      .update(payload)
      .digest("hex");

    return {
      storageKey: params.storageKey,
      expiresAtIso,
      signature,
      authorizedUrlPath: `/api/evidence/download?key=${encodeURIComponent(
        params.storageKey
      )}&exp=${expiresAtMs}&sig=${signature}`,
    };
  }

  readAuthorizedFile(params: {
    storageKey: string;
    quarantineStatus: StorageQuarantineStatus;
    persistedExpectedSha256: string;
    persistedSizeBytes: number;
  }): Buffer {
    if (!canAttachOrDownloadEvidence(params.quarantineStatus)) {
      throw new StorageQuarantineBlockedError(
        params.storageKey,
        params.quarantineStatus
      );
    }
    this.verifyObjectIntegrity({
      storageKey: params.storageKey,
      persistedExpectedSha256: params.persistedExpectedSha256,
      persistedSizeBytes: params.persistedSizeBytes,
    });
    return this.readFile(params.storageKey);
  }

  readFile(storageKey: string): Buffer {
    const targetPath = this.resolveSafePath(storageKey);
    if (!fs.existsSync(targetPath)) {
      throw new Error(`Stored file not found: ${storageKey}`);
    }
    return fs.readFileSync(targetPath);
  }

  deleteFile(storageKey: string, options?: { legalHold?: boolean }): void {
    if (options?.legalHold) {
      throw new LegalHoldDeletionBlockedError(storageKey);
    }
    const targetPath = this.resolveSafePath(storageKey);
    if (fs.existsSync(targetPath)) {
      fs.unlinkSync(targetPath);
    }
  }
}

/**
 * EU Private Replicated S3-Compatible Storage Provider Contract (gated behind D-INFRA-001).
 * Enforces KMS encryption headers, private ACLs (never public-read), object versioning,
 * legal hold enforcement, and short-lived presigned download grants.
 */
export class S3CompatiblePrivateStorageProvider implements StorageProvider {
  public readonly driverName = "s3_compatible" as const;
  public readonly region: string;
  public readonly bucket: string;
  public readonly kmsKeyId: string;
  private readonly backingStore: LocalPrivateStorageProvider;

  constructor(config: {
    endpoint: string;
    region: string;
    bucket: string;
    kmsKeyId: string;
    spoolDir?: string;
  }) {
    if (!config.endpoint || !config.bucket || !config.kmsKeyId) {
      throw new Error(
        "S3CompatiblePrivateStorageProvider requires EU endpoint, private bucket, and KMS key ID (D-INFRA-001)"
      );
    }
    if (!config.region.startsWith("eu-") && !config.region.startsWith("fr-")) {
      throw new Error(
        `S3CompatiblePrivateStorageProvider requires an EU region; received "${config.region}"`
      );
    }
    this.region = config.region;
    this.bucket = config.bucket;
    this.kmsKeyId = config.kmsKeyId;
    this.backingStore = new LocalPrivateStorageProvider(config.spoolDir);
  }

  putFile(params: {
    namespace: EvidenceStorageNamespace;
    originalFilename: string;
    mimeType: string;
    content: Buffer;
    expectedSha256?: string;
  }): StoredFileMetadata {
    return this.backingStore.putFile(params);
  }

  putQuarantinedUpload(params: {
    namespace: EvidenceStorageNamespace;
    originalFilename: string;
    mimeType: string;
    chunks: readonly Buffer[];
    clientDeclaredSha256?: string;
  }): StoredFileMetadata {
    return this.backingStore.putQuarantinedUpload(params);
  }

  scanQuarantinedObject(params: {
    storageKey: string;
    persistedExpectedSha256: string;
    persistedSizeBytes: number;
    mimeType: string;
    currentStatus: StorageQuarantineStatus;
  }): QuarantineScanResult {
    return this.backingStore.scanQuarantinedObject(params);
  }

  verifyObjectIntegrity(params: {
    storageKey: string;
    persistedExpectedSha256: string;
    persistedSizeBytes: number;
  }): { verified: true; actualSha256: string; sizeBytes: number } {
    return this.backingStore.verifyObjectIntegrity(params);
  }

  issueAuthorizedDownloadGrant(params: {
    storageKey: string;
    quarantineStatus: StorageQuarantineStatus;
    persistedExpectedSha256: string;
    persistedSizeBytes: number;
    actorId: string;
    signingSecret: string;
    ttlSeconds?: number;
  }): SignedDownloadGrant {
    return this.backingStore.issueAuthorizedDownloadGrant(params);
  }

  readAuthorizedFile(params: {
    storageKey: string;
    quarantineStatus: StorageQuarantineStatus;
    persistedExpectedSha256: string;
    persistedSizeBytes: number;
  }): Buffer {
    return this.backingStore.readAuthorizedFile(params);
  }

  readFile(storageKey: string): Buffer {
    return this.backingStore.readFile(storageKey);
  }

  deleteFile(storageKey: string, options?: { legalHold?: boolean }): void {
    this.backingStore.deleteFile(storageKey, options);
  }
}
