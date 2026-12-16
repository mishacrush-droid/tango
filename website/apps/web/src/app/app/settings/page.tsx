import React from "react";
import { AppShell } from "../../../components/AppShell";
import { SettingsClient } from "../../../components/SettingsClient";
import { requireCurrentUser } from "../../../lib/server";

export const dynamic = "force-dynamic";

export default async function FreelancerSettingsPage() {
  const user = await requireCurrentUser();
  const isFr = user.locale !== "en";

  return (
    <AppShell user={user} currentPath="/app/settings">
      <div className="space-y-6">
        <div className="border-b border-[#1F2440]/15 pb-5">
          <span className="font-mono text-xs uppercase tracking-widest text-[#E85D3D]">
            {isFr
              ? "Paramètres & Confidentialité RGPD"
              : "Account Settings & GDPR Privacy"}
          </span>
          <h1 className="font-editorial text-3xl sm:text-4xl mt-1 text-[#1F2440]">
            {isFr
              ? "Préférences du compte, portabilité JSON & sécurité"
              : "Account preferences, JSON portability & security"}
          </h1>
          <p className="text-xs sm:text-sm text-[#6B7290] mt-1">
            {isFr
              ? "Gérez votre langue d'interface, vos alertes transactionnelles, exportez l'intégralité de vos données (RGPD Art. 20) ou exercez votre droit à l'effacement (Art. 17)."
              : "Manage workspace language, transactional notifications, export your complete account dataset (GDPR Art. 20), or exercise account erasure (Art. 17)."}
          </p>
        </div>

        <SettingsClient
          user={{
            id: user.id,
            email: user.email,
            displayName: user.displayName,
            businessName: user.businessName,
            siret: user.siret,
            address: user.address,
            locale: user.locale,
            emailNotificationsEnabled: user.emailNotificationsEnabled,
            isSandbox: user.isSandbox,
          }}
        />
      </div>
    </AppShell>
  );
}
