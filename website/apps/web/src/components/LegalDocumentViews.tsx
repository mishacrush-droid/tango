import React from "react";
import Link from "next/link";
import { getConfig } from "@tango/config";
import { PublicShell } from "@/components/PublicShell";

export function LegalNoticeView({ locale }: { locale: "fr" | "en" }) {
  const cfg = getConfig();
  const isFr = locale === "fr";

  return (
    <PublicShell
      locale={locale}
      currentPath={isFr ? "/mentions-legales" : "/en/legal"}
    >
      <section className="py-16 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto space-y-8">
        {!isFr && (
          <div className="p-4 bg-[#FAF8F5] border border-[#1F2440]/20 rounded-sm text-xs font-mono leading-relaxed text-[#1F2440]/85 flex flex-wrap items-center justify-between gap-2">
            <span>
              Governing Law Notice: Tango is governed by French law. The{" "}
              <Link
                href="/mentions-legales"
                className="underline underline-offset-2 font-semibold text-[#1F2440] hover:text-[#E85D3D]"
              >
                French version (/mentions-legales)
              </Link>{" "}
              is the authoritative legal text.
            </span>
          </div>
        )}

        <div className="space-y-2">
          <span className="font-mono text-xs uppercase tracking-widest text-[#E85D3D]">
            {isFr
              ? "Informations Légales (LCEN art. 6-III)"
              : "Statutory Publisher Information (French LCEN)"}
          </span>
          <h1 className="font-editorial text-4xl sm:text-5xl text-[#1F2440]">
            {isFr ? "Mentions légales" : "Legal Notice"}
          </h1>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white border border-[#1F2440]/20 p-6 rounded-sm space-y-3 text-sm leading-relaxed">
            <div className="font-mono text-xs uppercase text-[#6B7290]">
              {isFr ? "01 · Éditeur du site" : "01 · Service Publisher"}
            </div>
            <p>
              <strong>{cfg.TANGO_LEGAL_ENTITY_NAME}</strong> —{" "}
              {cfg.TANGO_LEGAL_ENTITY_STATUS}.
            </p>
            <p>
              <strong>
                {isFr ? "Localisation :" : "Registered location:"}
              </strong>{" "}
              {cfg.TANGO_LEGAL_REGISTERED_ADDRESS}
            </p>
            {cfg.TANGO_LEGAL_SIREN ? (
              <p className="font-mono text-xs">
                <strong>SIREN :</strong> {cfg.TANGO_LEGAL_SIREN}
                {cfg.TANGO_LEGAL_RCS ? ` · RCS ${cfg.TANGO_LEGAL_RCS}` : ""}
              </p>
            ) : null}
            <p className="text-xs text-[#6B7290]">
              <strong>
                {isFr
                  ? "Direction de la publication :"
                  : "Publication Director:"}
              </strong>{" "}
              {cfg.TANGO_LEGAL_PUBLISHER_NAME} ·{" "}
              <a
                href={`mailto:${cfg.TANGO_LEGAL_CONTACT_EMAIL}`}
                className="underline underline-offset-2 text-[#1F2440]"
              >
                {cfg.TANGO_LEGAL_CONTACT_EMAIL}
              </a>
            </p>
          </div>

          <div className="bg-white border border-[#1F2440]/20 p-6 rounded-sm space-y-3 text-sm leading-relaxed">
            <div className="font-mono text-xs uppercase text-[#6B7290]">
              {isFr
                ? "02 · Hébergement & Résidence UE"
                : "02 · Hosting & EU Data Residency"}
            </div>
            <p>
              <strong>{isFr ? "Hébergeur :" : "Hosting infrastructure:"}</strong>{" "}
              {cfg.TANGO_LEGAL_HOST_NAME}
            </p>
            <p className="text-xs text-[#6B7290]">
              {cfg.TANGO_LEGAL_HOST_ADDRESS} —{" "}
              {isFr
                ? "Chiffrement des données au repos et en transit (TLS 1.3), journalisation immuable et sauvegardes gérées au sein de l'Union européenne."
                : "Encryption at rest and in transit (TLS 1.3), immutable audit logging, and backups operated exclusively within the European Union."}
            </p>
          </div>
        </div>

        <div className="bg-[#1F2440] text-[#FAF6F0] p-6 sm:p-8 rounded-sm space-y-4 text-sm leading-relaxed">
          <div className="font-mono text-xs uppercase tracking-wider text-[#F2B880]">
            {isFr
              ? "03 · Architecture des services de paiement & Statut réglementaire"
              : "03 · Payment Safeguarding Architecture & Regulatory Posture"}
          </div>
          <p className="text-[#FAF6F0]/90">
            {isFr
              ? "Tango conçoit un logiciel de pilotage contractuel et financier pour travailleurs indépendants. Conformément au Code monétaire et financier (art. L. 523-1), Tango n'encaisse et ne détient jamais de fonds pour compte de tiers en son nom propre."
              : "Tango builds contractual and financial workflow software for independent professionals. In accordance with the French Monetary and Financial Code (CMF art. L. 523-1), Tango never collects or holds third-party funds in its own name."}
          </p>
          <p className="text-xs text-[#A8ADC4]">
            {isFr
              ? "L'activation des flux de paiement réels s'effectue progressivement auprès des membres invités de la cohorte pilote, adossée à un prestataire de services de paiement (PSP) agréé dans l'Union européenne et à l'enregistrement d'agent de services de paiement auprès de l'ACPR. L'espace Sandbox accessible sur ce site fonctionne exclusivement en Mode Test avec des données fictives."
              : "Live payment flows roll out progressively to invited pilot cohort members through an EU-licensed Payment Service Provider (PSP) partner upon ACPR PSP-agent registration. The Interactive Sandbox available on this website operates strictly in Test Mode using sample data."}
          </p>
          <div className="pt-2 border-t border-[#6B7290]/30 text-xs font-mono text-[#A8ADC4] flex flex-wrap items-center justify-between gap-2">
            <span>
              {isFr ? "Contact juridique :" : "Legal inquiries:"}{" "}
              {cfg.TANGO_LEGAL_CONTACT_EMAIL}
            </span>
            <Link
              href={isFr ? "/securite" : "/en/security"}
              className="text-[#F2B880] hover:text-white underline underline-offset-4"
            >
              {isFr
                ? "Consulter l'architecture Sécurité →"
                : "View Security Architecture →"}
            </Link>
          </div>
        </div>
      </section>
    </PublicShell>
  );
}

export function PrivacyPolicyView({ locale }: { locale: "fr" | "en" }) {
  const cfg = getConfig();
  const isFr = locale === "fr";

  return (
    <PublicShell
      locale={locale}
      currentPath={isFr ? "/confidentialite" : "/en/privacy"}
    >
      <section className="py-16 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto space-y-8">
        {!isFr && (
          <div className="p-4 bg-[#FAF8F5] border border-[#1F2440]/20 rounded-sm text-xs font-mono leading-relaxed text-[#1F2440]/85">
            Governing Law Notice: This Privacy Policy implements EU GDPR and the
            French Loi Informatique et Libertés. The{" "}
            <Link
              href="/confidentialite"
              className="underline underline-offset-2 font-semibold text-[#1F2440] hover:text-[#E85D3D]"
            >
              French version (/confidentialite)
            </Link>{" "}
            prevails in case of discrepancy.
          </div>
        )}

        <div className="space-y-2">
          <span className="font-mono text-xs uppercase tracking-widest text-[#E85D3D]">
            {isFr
              ? "Protection des Données & RGPD (UE 2016/679)"
              : "Data Protection & EU GDPR (2016/679)"}
          </span>
          <h1 className="font-editorial text-4xl sm:text-5xl text-[#1F2440]">
            {isFr ? "Politique de confidentialité" : "Privacy Policy"}
          </h1>
        </div>

        <div className="bg-white border border-[#1F2440]/20 p-6 sm:p-8 rounded-sm space-y-6 text-sm leading-relaxed">
          <div className="space-y-2">
            <h2 className="font-editorial text-2xl text-[#1F2440]">
              {isFr
                ? "1. Responsable du traitement & Minimisation"
                : "1. Data Controller & Data Minimization"}
            </h2>
            <p className="text-[#1F2440]/85">
              {isFr
                ? `${cfg.TANGO_LEGAL_ENTITY_NAME} collecte uniquement les données strictement nécessaires à la gestion des candidatures à la cohorte pilote, à l'authentification des comptes invités et à l'exécution des espaces de travail Tango Séquestre. Tango ne stocke jamais de numéros de carte bancaire (PAN), cryptogrammes (CVV) ou identifiants bancaires bruts.`
                : `${cfg.TANGO_LEGAL_ENTITY_NAME} collects only the minimum personal and professional data required to process pilot cohort applications, authenticate invited members, and operate Tango Séquestre workspaces. Tango never stores raw payment card numbers (PAN), CVV codes, or banking credentials.`}
            </p>
          </div>

          <div className="space-y-2">
            <h2 className="font-editorial text-2xl text-[#1F2440]">
              {isFr
                ? "2. Isolation des espaces Sandbox (Mode Test 24h)"
                : "2. Isolated Sandbox Workspaces (24h Test Mode)"}
            </h2>
            <p className="text-[#1F2440]/85">
              {isFr
                ? "Les sessions lancées via le Sandbox interactif sont cloisonnées par visiteur et automatiquement purgées à l'issue de leur durée de vie de 24 heures. Nous recommandons de n'utiliser que des données fictives lors de vos essais en Mode Test."
                : "Workspaces launched via the Interactive Sandbox are tenant-isolated per browser session and automatically purged after 24 hours. Visitors should enter only non-confidential sample details while exploring Test Mode."}
            </p>
          </div>

          <div className="space-y-2">
            <h2 className="font-editorial text-2xl text-[#1F2440]">
              {isFr
                ? "3. Gouvernance IA & Confidentialité contractuelle"
                : "3. AI Governance & Document Confidentiality"}
            </h2>
            <p className="text-[#1F2440]/85">
              {isFr
                ? "Les outils d'assistance à la relecture (Contract Radar et préparation de relances) n'utilisent jamais vos documents pour entraîner des modèles tiers. Tout traitement externe éventuel est subordonné à un hébergement dans l'Union européenne avec engagement contractuel de zéro rétention."
                : "Tango's assistive contract review and reminder drafting tools never use customer documents to train third-party models. Any external model processing is strictly gated behind EU data residency and zero-retention Data Processing Agreements."}
            </p>
          </div>

          <div className="space-y-2">
            <h2 className="font-editorial text-2xl text-[#1F2440]">
              {isFr
                ? "4. Vos droits RGPD (Portabilité Art. 20 & Effacement Art. 17)"
                : "4. Your GDPR Rights (Portability Art. 20 & Erasure Art. 17)"}
            </h2>
            <p className="text-[#1F2440]/85">
              {isFr ? (
                <>
                  Depuis les paramètres de votre espace (<code>/app/settings</code>
                  ), vous disposez à tout moment d&apos;un export JSON complet de
                  vos données ainsi que d&apos;une commande de suppression de
                  compte (sous réserve des obligations légales de conservation
                  comptable). Pour toute demande relative à vos données :{" "}
                  <a
                    href={`mailto:${cfg.TANGO_LEGAL_DPO_EMAIL}`}
                    className="underline underline-offset-2 font-mono text-[#1F2440]"
                  >
                    {cfg.TANGO_LEGAL_DPO_EMAIL}
                  </a>
                  .
                </>
              ) : (
                <>
                  From your workspace settings (<code>/app/settings</code>), you
                  can download a complete machine-readable JSON export of your
                  account data or trigger account erasure at any time (subject to
                  statutory accounting retention rules). For privacy inquiries,
                  contact{" "}
                  <a
                    href={`mailto:${cfg.TANGO_LEGAL_DPO_EMAIL}`}
                    className="underline underline-offset-2 font-mono text-[#1F2440]"
                  >
                    {cfg.TANGO_LEGAL_DPO_EMAIL}
                  </a>
                  .
                </>
              )}
            </p>
          </div>
        </div>
      </section>
    </PublicShell>
  );
}

export function CookiePolicyView({ locale }: { locale: "fr" | "en" }) {
  const isFr = locale === "fr";

  return (
    <PublicShell
      locale={locale}
      currentPath={isFr ? "/cookies" : "/en/cookies"}
    >
      <section className="py-16 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto space-y-8">
        {!isFr && (
          <div className="p-4 bg-[#FAF8F5] border border-[#1F2440]/20 rounded-sm text-xs font-mono leading-relaxed text-[#1F2440]/85">
            CNIL &amp; ePrivacy Notice: Tango operates 100% free of advertising
            or cross-site tracking cookies. The{" "}
            <Link
              href="/cookies"
              className="underline underline-offset-2 font-semibold text-[#1F2440] hover:text-[#E85D3D]"
            >
              French version (/cookies)
            </Link>{" "}
            is the authoritative reference.
          </div>
        )}

        <div className="space-y-2">
          <span className="font-mono text-xs uppercase tracking-widest text-[#E85D3D]">
            {isFr
              ? "Sobriété Numérique & Conformité CNIL"
              : "Zero Ad Tracking & CNIL Exemption"}
          </span>
          <h1 className="font-editorial text-4xl sm:text-5xl text-[#1F2440]">
            {isFr ? "Politique de cookies" : "Cookie Policy"}
          </h1>
        </div>

        <div className="bg-white border border-[#1F2440]/20 p-6 sm:p-8 rounded-sm space-y-5 text-sm leading-relaxed">
          <p className="text-[#1F2440]/85">
            {isFr
              ? "Tango utilise exclusivement un cookie technique de session strictement nécessaire à l'authentification sécurisée sans mot de passe et à l'isolation de votre espace Sandbox. Aucun cookie publicitaire, pixel de reciblage ou traceur tiers n'est déposé sur votre terminal — exemptant ainsi votre navigation de tout bandeau intrusif conformément aux recommandations de la CNIL."
              : "Tango uses exclusively a strictly necessary technical session cookie required for passwordless authentication and isolated Sandbox workspaces. Zero advertising cookies, retargeting pixels, or third-party tracking cookies are placed on your device—keeping your browsing experience free of intrusive consent popups under French CNIL guidelines."}
          </p>

          <div className="overflow-x-auto border border-[#1F2440]/15 rounded-sm">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-[#FAF6F0] border-b border-[#1F2440]/15 text-[#1F2440]">
                <tr>
                  <th className="p-3">{isFr ? "Nom du cookie" : "Cookie Name"}</th>
                  <th className="p-3">{isFr ? "Finalité" : "Purpose"}</th>
                  <th className="p-3">
                    {isFr ? "Attributs sécurité" : "Security Attributes"}
                  </th>
                  <th className="p-3">{isFr ? "Durée max" : "Max Lifetime"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1F2440]/10 text-[#1F2440]/85">
                <tr>
                  <td className="p-3 font-semibold">tango_session</td>
                  <td className="p-3">
                    {isFr
                      ? "Maintien de la session authentifiée ou de l'espace Sandbox isolé"
                      : "Authenticated member session or isolated 24h Sandbox session"}
                  </td>
                  <td className="p-3">
                    HttpOnly, SameSite=Lax, Secure (HTTPS), SHA-256
                  </td>
                  <td className="p-3 tabular-nums">
                    {isFr ? "24h (Sandbox) / 7 jours" : "24h (Sandbox) / 7 days"}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <p className="text-xs font-mono text-[#6B7290]">
            <Link
              href={isFr ? "/confidentialite" : "/en/privacy"}
              className="underline underline-offset-2 text-[#1F2440] hover:text-[#E85D3D]"
            >
              {isFr
                ? "Consulter notre Politique de confidentialité →"
                : "Read our full Privacy Policy →"}
            </Link>
          </p>
        </div>
      </section>
    </PublicShell>
  );
}
