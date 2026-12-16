export type LogSeverity = "DEBUG" | "INFO" | "WARN" | "ERROR" | "CRITICAL";

export interface CorrelationContext {
  requestId?: string;
  jobId?: string;
  sequestreId?: string;
  providerAttemptId?: string;
  actorId?: string;
}

const SENSITIVE_KEY_SUBSTRINGS = [
  "secret",
  "pepper",
  "token",
  "password",
  "recoverycode",
  "apikey",
  "api_key",
  "authorization",
  "cookie",
  "signatureheader",
  "rawbody",
  "contracttext",
  "contractcontent",
  "clauseexcerpt",
  "iban",
  "pan",
  "cardnumber",
  "cvv",
  "cvc",
];

// Matches IBAN-like patterns (e.g. FR7630006000011234567890189)
const IBAN_REGEX = /\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b/g;
// Matches PAN-like 13-19 digit sequences (with optional spaces/hyphens)
const PAN_REGEX = /\b(?:\d[ -]*?){13,19}\b/g;
// Matches Tango bearer/webhook prefixes
const TOKEN_PREFIX_REGEX = /\b(?:scli|ctok|cgs|sess|mlk|whsec|rk|sk)_[A-Za-z0-9_-]{8,}\b/g;

export function redactSensitiveString(input: string): string {
  return input
    .replace(TOKEN_PREFIX_REGEX, "[REDACTED_TOKEN]")
    .replace(IBAN_REGEX, "[REDACTED_IBAN]")
    .replace(PAN_REGEX, "[REDACTED_PAN]");
}

/**
 * Recursively redacts secrets, bearer/guest/session tokens, webhook signatures,
 * raw contract text, IBANs, and card PANs before structured logging or metrics export.
 */
export function redactSensitiveFields(value: unknown, depth = 0): unknown {
  if (depth > 8) return "[MAX_DEPTH]";
  if (value === null || value === undefined) return value;
  if (typeof value === "string") {
    return redactSensitiveString(value);
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveFields(item, depth + 1));
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      const lower = k.toLowerCase();
      if (SENSITIVE_KEY_SUBSTRINGS.some((sub) => lower.includes(sub))) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = redactSensitiveFields(v, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

export interface StructuredLogEntry {
  timestampIso: string;
  severity: LogSeverity;
  service: "web" | "worker" | "domain";
  event: string;
  correlation: CorrelationContext;
  attributes: Record<string, unknown>;
}

export class ObservabilityRegistry {
  private readonly logs: StructuredLogEntry[] = [];
  private readonly counters = new Map<string, number>();
  private readonly gauges = new Map<string, number>();
  private readonly maxRetainedInMemoryLogs: number;

  constructor(options?: { maxRetainedInMemoryLogs?: number }) {
    this.maxRetainedInMemoryLogs = options?.maxRetainedInMemoryLogs ?? 500;
  }

  log(params: {
    severity: LogSeverity;
    service: "web" | "worker" | "domain";
    event: string;
    correlation?: CorrelationContext;
    attributes?: Record<string, unknown>;
  }): StructuredLogEntry {
    const entry: StructuredLogEntry = {
      timestampIso: new Date().toISOString(),
      severity: params.severity,
      service: params.service,
      event: params.event,
      correlation: {
        requestId: params.correlation?.requestId,
        jobId: params.correlation?.jobId,
        sequestreId: params.correlation?.sequestreId,
        providerAttemptId: params.correlation?.providerAttemptId,
        actorId: params.correlation?.actorId,
      },
      attributes: (redactSensitiveFields(params.attributes ?? {}) ??
        {}) as Record<string, unknown>,
    };

    this.logs.push(entry);
    if (this.logs.length > this.maxRetainedInMemoryLogs) {
      this.logs.shift();
    }
    return entry;
  }

  incrementCounter(metricName: string, delta = 1): number {
    const next = (this.counters.get(metricName) ?? 0) + delta;
    this.counters.set(metricName, next);
    return next;
  }

  setGauge(metricName: string, value: number): void {
    this.gauges.set(metricName, value);
  }

  getCounter(metricName: string): number {
    return this.counters.get(metricName) ?? 0;
  }

  getGauge(metricName: string): number {
    return this.gauges.get(metricName) ?? 0;
  }

  getSnapshot(): {
    counters: Record<string, number>;
    gauges: Record<string, number>;
    recentLogs: readonly StructuredLogEntry[];
  } {
    return {
      counters: Object.fromEntries(this.counters.entries()),
      gauges: Object.fromEntries(this.gauges.entries()),
      recentLogs: [...this.logs],
    };
  }
}
