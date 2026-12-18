import React from "react";
import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { Bell, CheckCircle2, Mail } from "lucide-react";
import { notifications, sequestres } from "@tango/db";
import { formatDateTimeLocale, StatusBadge } from "@tango/ui";
import { AppShell } from "../../../components/AppShell";
import {
  getInitializedService,
  requireCurrentUser,
} from "../../../lib/server";

export const dynamic = "force-dynamic";

export default async function FreelancerNotificationsPage() {
  const user = await requireCurrentUser();
  const isFr = user.locale !== "en";
  const service = await getInitializedService();
  const db = service.db;

  const items = await db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, user.id))
    .orderBy(desc(notifications.createdAt));

  const userSequestres = await db
    .select()
    .from(sequestres)
    .where(eq(sequestres.freelancerId, user.id));
  const seqMap = new Map(userSequestres.map((s) => [s.id, s]));

  const deliveredCount = items.filter(
    (n) => n.emailDeliveryStatus === "DELIVERED_LOCAL"
  ).length;

  return (
    <AppShell
      user={user}
      currentPath="/app/notifications"
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1F2440]/15 pb-5">
          <div>
            <span className="font-mono text-xs uppercase tracking-widest text-[#E85D3D]">
              {isFr
                ? "Chronologie Transactionnelle · Alertes & E-mails"
                : "Transactional Timeline · Alerts & Emails"}
            </span>
            <h1 className="font-editorial text-3xl sm:text-4xl mt-1 text-[#1F2440]">
              {isFr
                ? `Notifications & état d'acheminement (${items.length})`
                : `Notifications & delivery timeline (${items.length})`}
            </h1>
            <p className="text-xs sm:text-sm text-[#6B7290] mt-1">
              {isFr
                ? "Suivi chronologique de vos événements de séquestre et des confirmations transactionnelles générées."
                : "Chronological timeline of séquestre milestone events and transactional email notifications."}
            </p>
          </div>

          <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
            <div className="px-3.5 py-2 bg-white border border-[#1F2440]/20 rounded-2xl flex items-center gap-2">
              <CheckCircle2
                className="w-3.5 h-3.5 text-emerald-700"
                aria-hidden="true"
              />
              <span>
                {deliveredCount}/{items.length}{" "}
                {isFr ? "enregistrées" : "recorded"}
              </span>
            </div>
          </div>
        </div>

        <div className="bg-white border border-[#1F2440]/20 rounded-2xl overflow-hidden shadow-sm">
          {items.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <div className="w-10 h-10 rounded-full bg-[#FAF6F0] border border-[#E0D7C9] mx-auto flex items-center justify-center text-[#6B7290]">
                <Bell className="w-5 h-5" aria-hidden="true" />
              </div>
              <p className="text-sm text-[#6B7290]">
                {isFr
                  ? "Aucune notification enregistrée pour le moment."
                  : "No notifications recorded yet."}
              </p>
            </div>
          ) : (
            <ol className="divide-y divide-[#1F2440]/10">
              {items.map((n) => {
                const seq = n.sequestreId
                  ? seqMap.get(n.sequestreId)
                  : undefined;

                return (
                  <li
                    key={n.id}
                    data-testid={`notification-item-${n.category}`}
                    className="p-5 hover:bg-[#FAF6F0]/40 transition-colors flex flex-col md:flex-row md:items-start justify-between gap-4"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <span className="w-8 h-8 rounded-full bg-[#FAF6F0] border border-[#E0D7C9] text-[#1F2440] inline-flex items-center justify-center shrink-0 mt-0.5">
                        <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                      </span>

                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs uppercase font-bold text-[#E85D3D]">
                            {n.category}
                          </span>
                          <StatusBadge
                            label="IN_APP + EMAIL"
                            tone="neutral"
                          />
                          <StatusBadge
                            label={
                              isFr
                                ? `Livraison: ${n.emailDeliveryStatus}`
                                : `Delivery: ${n.emailDeliveryStatus}`
                            }
                            tone={
                              n.emailDeliveryStatus === "DELIVERED_LOCAL"
                                ? "success"
                                : n.emailDeliveryStatus === "FAILED"
                                  ? "danger"
                                  : "warning"
                            }
                          />
                        </div>

                        <div className="text-sm font-semibold text-[#1F2440]">
                          {isFr ? n.titleFr : n.titleEn}
                        </div>

                        <p className="text-xs text-[#6B7290] leading-relaxed">
                          {isFr ? n.bodyFr : n.bodyEn}
                        </p>

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-mono tabular-nums text-[#6B7290]">
                          <span>
                            {isFr ? "Destinataire :" : "Recipient:"}{" "}
                            {n.recipientEmail}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {formatDateTimeLocale(n.createdAt, user.locale)}
                          </span>
                          {seq && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#1F2440]">
                                {seq.title}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {n.sequestreId && (
                      <Link
                        href={`/app/sequestres/${n.sequestreId}`}
                        className="tango-btn-press px-3.5 py-2 border border-[#1F2440]/25 hover:border-[#1F2440] hover:bg-[#FAF6F0] text-xs font-mono uppercase rounded-2xl shrink-0 self-start"
                      >
                        {isFr ? "Ouvrir le Séquestre →" : "Open Séquestre →"}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </div>
    </AppShell>
  );
}
