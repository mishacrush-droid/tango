import React from "react";
import { desc, eq } from "drizzle-orm";
import { clients, sequestres } from "@tango/db";
import { getInitializedService, requireFreelancerUser } from "@/lib/server";
import { AppShell } from "@/components/AppShell";
import { ClientsManagerClient } from "@/components/ClientsManagerClient";

export default async function ClientsPage() {
  const user = await requireFreelancerUser();
  const isFr = user.locale !== "en";
  const service = await getInitializedService();

  const userClients = await service.db
    .select()
    .from(clients)
    .where(eq(clients.freelancerId, user.id))
    .orderBy(desc(clients.createdAt));

  const userSequestres = await service.db
    .select()
    .from(sequestres)
    .where(eq(sequestres.freelancerId, user.id));

  const statsByClient = new Map<
    string,
    { agreementCount: number; totalVolumeCents: number }
  >();
  for (const s of userSequestres) {
    const prev = statsByClient.get(s.clientId) ?? {
      agreementCount: 0,
      totalVolumeCents: 0,
    };
    statsByClient.set(s.clientId, {
      agreementCount: prev.agreementCount + 1,
      totalVolumeCents: prev.totalVolumeCents + s.totalAmountCents,
    });
  }

  const enrichedClients = userClients.map((c) => {
    const st = statsByClient.get(c.id);
    return {
      ...c,
      agreementCount: st?.agreementCount ?? 0,
      totalVolumeCents: st?.totalVolumeCents ?? 0,
    };
  });

  return (
    <AppShell user={user}>
      <div className="space-y-6">
        <div className="border-b border-[#1F2440]/15 pb-5">
          <span className="font-mono text-xs uppercase tracking-widest text-[#E85D3D]">
            {isFr
              ? "Relations Clients & Historique de Missions"
              : "Direct Clients & Relationship History"}
          </span>
          <h1 className="font-editorial text-3xl sm:text-4xl mt-1 text-[#1F2440]">
            {isFr ? "Vos clients directs" : "Your direct clients"}
          </h1>
          <p className="text-xs sm:text-sm text-[#6B7290] mt-1">
            {isFr
              ? "Suivez l'historique de vos missions sans litige. Tous les clients bénéficient de la même tarification unique : 4,9 % HT par jalon (min. 9 € HT) + TVA 20 %, sans abonnement."
              : "Track clean completed missions per client. All clients share the same flat rate: 4.9% excl. VAT per milestone (min €9 excl. VAT) + 20% VAT, with zero subscription."}
          </p>
        </div>
        <ClientsManagerClient
          initialClients={enrichedClients}
          locale={user.locale}
        />
      </div>
    </AppShell>
  );
}
