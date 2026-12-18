// Bilingual copy & WebVTT caption definitions for all 3 Tango promotional demo videos.
// Strictly aligned with Tango's live landing page copy, ACPR posture, and EU AI Act art. 50 labeling.

export const VIDEO_SPECS = [
  {
    id: "sequestre",
    slug: "tango-sequestre-workflow",
    durationSec: 30,
    posterTimeSec: 15.8, // Split client funding + live double-entry ledger (iconic hero frame)
  },
  {
    id: "client",
    slug: "tango-client-protection",
    durationSec: 26,
    posterTimeSec: 9.6, // Passwordless guest portal accepted v1 (clean, cursor faded out)
  },
  {
    id: "copilot",
    slug: "tango-copilot-salaire",
    durationSec: 26,
    posterTimeSec: 8.8, // Contract Radar with live legal flags & scan
  },
];

export const CAPTIONS = {
  sequestre: {
    fr: [
      [0.2, 4.0, "82 % des entreprises françaises subissent des retards de paiement. Avec Tango Séquestre, la confiance se danse à deux."],
      [4.4, 9.9, "Étape 1 : créez votre accord par jalons (30 / 40 / 30), scellez la version v1 par empreinte SHA-256 et partagez le lien invité."],
      [10.4, 16.9, "Étape 2 : sans créer de compte, votre client provisionne l'acompte de 30 % (3 600 €). Le webhook PSP crédite le grand livre équilibré."],
      [17.4, 22.5, "Étape 3 : le jalon est financé à 100 %. Déposez vos livrables horodatés face aux critères d'acceptation binaires."],
      [23.0, 26.6, "Étape 4 : votre client approuve le jalon. Les 3 600 € sont libérés et l'appel de fonds du jalon 2 se prépare automatiquement."],
      [26.8, 29.8, "Tango Séquestre — sécurisé avant de démarrer. Gratuit jusqu'à 1 000 €."],
    ],
    en: [
      [0.2, 4.0, "82% of French businesses face late payments. With Tango Séquestre, trust takes two."],
      [4.4, 9.9, "Step 1: structure your 30 / 40 / 30 milestones, seal version v1 with a SHA-256 hash, and share the guest link."],
      [10.4, 16.9, "Step 2: with zero signup, your client funds the 30% acompte (€3,600). A signed PSP webhook posts to the balanced double-entry ledger."],
      [17.4, 22.5, "Step 3: Milestone 1 is 100% funded. Submit timestamped deliverables checked against binary acceptance criteria."],
      [23.0, 26.6, "Step 4: your client approves. €3,600 releases immediately and the Milestone 2 top-up call prepares automatically."],
      [26.8, 29.8, "Tango Séquestre — secured before work starts. Free up to €1,000."],
    ],
  },
  client: {
    fr: [
      [0.2, 3.3, "Tango Séquestre est conçu pour que vos clients disent oui : une garantie de bonne fin, sans création de compte."],
      [3.7, 9.7, "Votre client ouvre un lien unique sécurisé, choisit FR ou EN, et accepte l'accord v1 en moins de deux minutes."],
      [10.2, 15.2, "Besoin d'ajuster le périmètre ? La v1 est archivée et une v2 scellée exige la ré-acceptation explicite du client."],
      [15.7, 21.2, "À la livraison : approuver, demander une révision ou ouvrir un litige. En cas de litige, les fonds sont gelés pour médiation humaine — jamais par une IA."],
      [21.7, 25.8, "La confiance prouvée fait baisser vos frais : 0 € jusqu'à 1 000 €, puis 4,9 %, 2,9 % et 1,9 % plafonné à 990 €."],
    ],
    en: [
      [0.2, 3.3, "Built so your clients say yes: a structured delivery guarantee, with zero signup required."],
      [3.7, 9.7, "Your buyer opens a unique secure link, toggles FR or EN, and accepts version v1 in under two minutes."],
      [10.2, 15.2, "Scope changes? Version v1 stays archived and a sealed v2 requires fresh explicit client consent."],
      [15.7, 21.2, "At review: approve, request changes, or open a dispute. Disputed funds freeze for human arbitration — never auto-decided by AI."],
      [21.7, 25.8, "Proven trust lowers your fees: €0 up to €1,000, then 4.9%, 2.9%, and 1.9% capped at €990."],
    ],
  },
  copilot: {
    fr: [
      [0.2, 3.3, "Tango Copilot — une IA consultative sous contrôle humain, avant de signer et après avoir encaissé."],
      [3.7, 10.2, "Contract Radar analyse vos contrats clients et signale les clauses à risque avec citations du droit français et suggestions de reformulation."],
      [10.7, 15.2, "Collez un brief projet : Scope-to-Séquestre prépare automatiquement vos jalons 30 / 40 / 30 et critères binaires."],
      [15.7, 19.5, "Des brouillons de relance factuels citant l'indemnité de 40 € et BCE + 10 pts — jamais envoyés sans votre approbation."],
      [20.0, 23.6, "Feuille de route : bientôt, Tango Salaire répartira vos encaissements entre URSSAF, réserve de lissage et salaire mensuel régulier."],
      [23.8, 25.8, "Tango — sécurisé avant, lissé après. usetango.fr"],
    ],
    en: [
      [0.2, 3.3, "Tango Copilot — advisory AI under human oversight, before you sign and after you get paid."],
      [3.7, 10.2, "Contract Radar scans client agreements, flagging risky clauses with French statutory citations and suggested redlines."],
      [10.7, 15.2, "Paste any project brief: Scope-to-Séquestre drafts structured 30 / 40 / 30 milestones and binary criteria in one click."],
      [15.7, 19.5, "Calm, legal-grounded payment reminder drafts citing the €40 recovery indemnity and ECB + 10 pts — never sent without approval."],
      [20.0, 23.6, "Upcoming roadmap: Tango Salaire will split released payouts across URSSAF, smoothing reserves, and a steady monthly salary."],
      [23.8, 25.8, "Tango — secured before, smoothed after. usetango.fr"],
    ],
  },
};

function fmtVttTime(sec) {
  const ms = Math.round(sec * 1000);
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const r = ms % 1000;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(r).padStart(3, "0")}`;
}

export function buildVtt(videoId, locale) {
  const cues = CAPTIONS[videoId][locale];
  const lines = ["WEBVTT", ""];
  cues.forEach(([start, end, text], idx) => {
    lines.push(String(idx + 1));
    lines.push(`${fmtVttTime(start)} --> ${fmtVttTime(end)}`);
    lines.push(text);
    lines.push("");
  });
  return lines.join("\n");
}
