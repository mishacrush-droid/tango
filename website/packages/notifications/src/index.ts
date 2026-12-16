import crypto from "node:crypto";
import net from "node:net";
import tls from "node:tls";

export type AnalyticsEventName =
  | "pilot.signup"
  | "demo.started"
  | "sandbox.started"
  | "sandbox.reset"
  | "auth.registered"
  | "onboarding.completed"
  | "sequestre.created"
  | "sequestre.sent"
  | "client.agreement_viewed"
  | "client.agreement_accepted"
  | "funding.started"
  | "funding.succeeded"
  | "funding.failed"
  | "deliverable.submitted"
  | "milestone.approved"
  | "milestone.changes_requested"
  | "dispute.opened"
  | "dispute.resolved"
  | "release.requested"
  | "release.completed"
  | "release.failed"
  | "refund.requested"
  | "refund.completed"
  | "refund.failed"
  | "reminder.approved"
  | "reminder.sent"
  | "invoice.created";

export interface AnalyticsEventRecord {
  id: string;
  eventName: AnalyticsEventName;
  userId?: string | null;
  sequestreId?: string | null;
  milestoneId?: string | null;
  properties: Record<string, string | number | boolean | null>;
  occurredAtIso: string;
}

const FORBIDDEN_ANALYTICS_KEYS = [
  "token",
  "rawtoken",
  "clienttoken",
  "sessiontoken",
  "magiclinktoken",
  "contracttext",
  "contractcontent",
  "clauseexcerpt",
  "rawdocument",
  "password",
  "secret",
];

/**
 * Sanitizes analytics properties to guarantee that auth/session/client tokens,
 * uploaded contract contents, and AI clause excerpts never enter analytics logs.
 */
export function sanitizeAnalyticsProperties(
  props: Record<string, string | number | boolean | null | undefined>
): Record<string, string | number | boolean | null> {
  const clean: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined) continue;
    const lowerKey = key.toLowerCase();
    if (FORBIDDEN_ANALYTICS_KEYS.some((forbidden) => lowerKey.includes(forbidden))) {
      continue;
    }
    if (typeof value === "string" && value.length > 240) {
      clean[key] = `${value.slice(0, 240)}...[truncated]`;
    } else {
      clean[key] = value;
    }
  }
  return clean;
}

export class AnalyticsService {
  private readonly events: AnalyticsEventRecord[] = [];

  track(params: {
    eventName: AnalyticsEventName;
    userId?: string | null;
    sequestreId?: string | null;
    milestoneId?: string | null;
    properties?: Record<string, string | number | boolean | null | undefined>;
  }): AnalyticsEventRecord {
    const record: AnalyticsEventRecord = {
      id: crypto.randomUUID(),
      eventName: params.eventName,
      userId: params.userId ?? null,
      sequestreId: params.sequestreId ?? null,
      milestoneId: params.milestoneId ?? null,
      properties: sanitizeAnalyticsProperties(params.properties ?? {}),
      occurredAtIso: new Date().toISOString(),
    };
    this.events.push(record);
    return record;
  }

  getEvents(): readonly AnalyticsEventRecord[] {
    return [...this.events];
  }
}

export type EmailDeliveryStatus =
  | "QUEUED"
  | "DELIVERED_LOCAL"
  | "DELIVERED_PROVIDER"
  | "FAILED";

export type OutboundEmailCategory =
  | "MAGIC_LINK"
  | "PILOT_CONFIRMATION"
  | "PILOT_LEAD_ALERT"
  | "CLIENT_INVITATION"
  | "FUNDING_CONFIRMATION"
  | "FUNDING_TOP_UP_REQUEST"
  | "DELIVERABLE_SUBMITTED"
  | "MILESTONE_APPROVED"
  | "CHANGES_REQUESTED"
  | "RELEASE_CONFIRMED"
  | "REFUND_CONFIRMED"
  | "DISPUTE_UPDATE"
  | "DUNNING_REMINDER";

export interface OutboundEmailMessage {
  id: string;
  toEmail: string;
  subject: string;
  bodyText: string;
  category: OutboundEmailCategory;
  status: EmailDeliveryStatus;
  providerMessageId?: string | null;
  sequestreId?: string | null;
  approvedByUserId?: string | null;
  createdAtIso: string;
}

export type SendEmailInput = Omit<
  OutboundEmailMessage,
  "id" | "status" | "createdAtIso"
> & {
  simulateFailure?: boolean;
};

export interface EmailProvider {
  readonly providerName: string;
  sendEmail(input: SendEmailInput): Promise<OutboundEmailMessage>;
  getSentEmails(): readonly OutboundEmailMessage[];
}

function assertHumanGateForDunning(input: SendEmailInput): void {
  if (input.category === "DUNNING_REMINDER" && !input.approvedByUserId) {
    throw new Error(
      "Dunning reminders require explicit human freelancer approval before sending"
    );
  }
}

/**
 * Local email catcher adapter for development and CI/E2E testing.
 * Never logs raw tokens to stdout; requires explicit `approvedByUserId` for DUNNING_REMINDER.
 */
export class LocalMailCatcherProvider implements EmailProvider {
  public readonly providerName: string = "local_catcher";
  private readonly outbox: OutboundEmailMessage[] = [];

  async sendEmail(input: SendEmailInput): Promise<OutboundEmailMessage> {
    assertHumanGateForDunning(input);

    const msg: OutboundEmailMessage = {
      id: crypto.randomUUID(),
      toEmail: input.toEmail,
      subject: input.subject,
      bodyText: input.bodyText,
      category: input.category,
      sequestreId: input.sequestreId ?? null,
      approvedByUserId: input.approvedByUserId ?? null,
      status: input.simulateFailure ? "FAILED" : "DELIVERED_LOCAL",
      createdAtIso: new Date().toISOString(),
    };

    this.outbox.push(msg);
    return msg;
  }

  getSentEmails(): readonly OutboundEmailMessage[] {
    return [...this.outbox];
  }
}

/**
 * Production HTTP adapter for Resend (`https://api.resend.com/emails`).
 */
export class ResendHttpEmailProvider extends LocalMailCatcherProvider {
  public override readonly providerName = "resend";
  private readonly apiKey: string;
  private readonly fromAddress: string;

  constructor(params: { apiKey: string; fromAddress: string }) {
    super();
    this.apiKey = params.apiKey;
    this.fromAddress = params.fromAddress;
  }

  override async sendEmail(input: SendEmailInput): Promise<OutboundEmailMessage> {
    assertHumanGateForDunning(input);
    if (!this.apiKey || input.simulateFailure) {
      const failed = await super.sendEmail({ ...input, simulateFailure: true });
      return failed;
    }

    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: this.fromAddress,
          to: [input.toEmail],
          subject: input.subject,
          text: input.bodyText,
        }),
      });
      if (!res.ok) {
        return super.sendEmail({ ...input, simulateFailure: true });
      }
      const json = (await res.json()) as { id?: string };
      const recorded = await super.sendEmail(input);
      return {
        ...recorded,
        status: "DELIVERED_PROVIDER",
        providerMessageId: json.id ?? null,
      };
    } catch {
      return super.sendEmail({ ...input, simulateFailure: true });
    }
  }
}

/**
 * Production HTTP adapter for Postmark (`https://api.postmarkapp.com/email`).
 */
export class PostmarkHttpEmailProvider extends LocalMailCatcherProvider {
  public override readonly providerName = "postmark";
  private readonly serverToken: string;
  private readonly fromAddress: string;

  constructor(params: { serverToken: string; fromAddress: string }) {
    super();
    this.serverToken = params.serverToken;
    this.fromAddress = params.fromAddress;
  }

  override async sendEmail(input: SendEmailInput): Promise<OutboundEmailMessage> {
    assertHumanGateForDunning(input);
    if (!this.serverToken || input.simulateFailure) {
      return super.sendEmail({ ...input, simulateFailure: true });
    }

    try {
      const res = await fetch("https://api.postmarkapp.com/email", {
        method: "POST",
        headers: {
          "X-Postmark-Server-Token": this.serverToken,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          From: this.fromAddress,
          To: input.toEmail,
          Subject: input.subject,
          TextBody: input.bodyText,
          MessageStream: "outbound",
        }),
      });
      if (!res.ok) {
        return super.sendEmail({ ...input, simulateFailure: true });
      }
      const json = (await res.json()) as { MessageID?: string };
      const recorded = await super.sendEmail(input);
      return {
        ...recorded,
        status: "DELIVERED_PROVIDER",
        providerMessageId: json.MessageID ?? null,
      };
    } catch {
      return super.sendEmail({ ...input, simulateFailure: true });
    }
  }
}

function extractBareEmail(address: string): string {
  const match = address.match(/<([^>]+)>/);
  return (match ? match[1]! : address).trim();
}

/**
 * Zero-dependency RFC 5321 SMTP transport supporting both `smtp://` (e.g. Mailpit / relay)
 * and `smtps://` (implicit TLS port 465 for EU relays such as Scaleway TEM, Brevo, Mailjet).
 */
export class SmtpSocketEmailProvider extends LocalMailCatcherProvider {
  public override readonly providerName = "smtp";
  private readonly smtpUrl: string;
  private readonly fromAddress: string;

  constructor(params: { smtpUrl: string; fromAddress: string }) {
    super();
    this.smtpUrl = params.smtpUrl;
    this.fromAddress = params.fromAddress;
  }

  override async sendEmail(input: SendEmailInput): Promise<OutboundEmailMessage> {
    assertHumanGateForDunning(input);
    if (!this.smtpUrl || input.simulateFailure) {
      return super.sendEmail({ ...input, simulateFailure: true });
    }

    try {
      const parsed = new URL(this.smtpUrl);
      const useImplicitTls = parsed.protocol === "smtps:";
      const host = parsed.hostname;
      const port = parsed.port
        ? Number(parsed.port)
        : useImplicitTls
          ? 465
          : 587;
      const username = parsed.username
        ? decodeURIComponent(parsed.username)
        : "";
      const password = parsed.password
        ? decodeURIComponent(parsed.password)
        : "";

      await new Promise<void>((resolve, reject) => {
        const socket = useImplicitTls
          ? tls.connect({ host, port, servername: host })
          : net.createConnection({ host, port });

        let buffer = "";
        const steps: Array<() => void> = [];
        let stepIdx = 0;

        const writeCmd = (cmd: string) => {
          socket.write(`${cmd}\r\n`);
        };

        const advance = () => {
          const fn = steps[stepIdx];
          stepIdx += 1;
          if (fn) {
            fn();
          }
        };

        steps.push(() => writeCmd(`EHLO usetango.fr`));
        if (username && password) {
          steps.push(() => writeCmd("AUTH LOGIN"));
          steps.push(() =>
            writeCmd(Buffer.from(username, "utf8").toString("base64"))
          );
          steps.push(() =>
            writeCmd(Buffer.from(password, "utf8").toString("base64"))
          );
        }
        steps.push(() =>
          writeCmd(`MAIL FROM:<${extractBareEmail(this.fromAddress)}>`)
        );
        steps.push(() =>
          writeCmd(`RCPT TO:<${extractBareEmail(input.toEmail)}>`)
        );
        steps.push(() => writeCmd("DATA"));
        steps.push(() => {
          const safeBody = input.bodyText
            .replace(/\r?\n/g, "\r\n")
            .replace(/^\./gm, "..");
          const rawMime = [
            `From: ${this.fromAddress}`,
            `To: ${input.toEmail}`,
            `Subject: =?UTF-8?B?${Buffer.from(input.subject, "utf8").toString("base64")}?=`,
            `Date: ${new Date().toUTCString()}`,
            `MIME-Version: 1.0`,
            `Content-Type: text/plain; charset=UTF-8`,
            `Content-Transfer-Encoding: 8bit`,
            "",
            safeBody,
            ".",
          ].join("\r\n");
          writeCmd(rawMime);
        });
        steps.push(() => {
          writeCmd("QUIT");
          socket.end();
          resolve();
        });

        socket.setTimeout(6000, () => {
          socket.destroy();
          reject(new Error("SMTP connection timeout"));
        });

        socket.on("error", (err) => reject(err));

        socket.on("data", (chunk: Buffer) => {
          buffer += chunk.toString("utf8");
          const lines = buffer.split("\r\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            if (!line) continue;
            // Multi-line SMTP responses have '-' after 3-digit code; final line has ' '
            if (/^\d{3}-/.test(line)) continue;
            const code = Number(line.slice(0, 3));
            if (code >= 400) {
              socket.destroy();
              reject(new Error(`SMTP error ${code}`));
              return;
            }
            advance();
          }
        });
      });

      const recorded = await super.sendEmail(input);
      return {
        ...recorded,
        status: "DELIVERED_PROVIDER",
      };
    } catch {
      return super.sendEmail({ ...input, simulateFailure: true });
    }
  }
}

export function createConfiguredEmailProvider(params: {
  provider: "local_catcher" | "resend" | "postmark" | "smtp" | "transactional_smtp";
  fromAddress: string;
  resendApiKey?: string;
  postmarkServerToken?: string;
  smtpUrl?: string;
  mailpitHost?: string;
  mailpitPort?: number;
}): LocalMailCatcherProvider {
  if (params.provider === "resend") {
    return new ResendHttpEmailProvider({
      apiKey: params.resendApiKey ?? "",
      fromAddress: params.fromAddress,
    });
  }
  if (params.provider === "postmark") {
    return new PostmarkHttpEmailProvider({
      serverToken: params.postmarkServerToken ?? "",
      fromAddress: params.fromAddress,
    });
  }
  if (params.provider === "smtp" || params.provider === "transactional_smtp") {
    const fallbackSmtp = `smtp://${params.mailpitHost ?? "localhost"}:${params.mailpitPort ?? 1025}`;
    return new SmtpSocketEmailProvider({
      smtpUrl: params.smtpUrl || fallbackSmtp,
      fromAddress: params.fromAddress,
    });
  }
  return new LocalMailCatcherProvider();
}

export * from "./stage2-email-and-esign";
