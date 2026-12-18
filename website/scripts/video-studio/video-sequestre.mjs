// Video 1: Tango Séquestre — End-to-End 4-Step Workflow (30.0s, FR & EN)
import {
  CHECK_SVG,
  FILE_SVG,
  LOCK_SVG,
  SHIELD_SVG,
  tangoLoopSvg,
  wrapDocument,
} from "./shared-styles.mjs";

export function buildSequestreHtml(locale = "fr") {
  const isFr = locale === "fr";

  const copy = isFr
    ? {
        docTitle: "Tango Séquestre — Le cycle complet",
        s0Eyebrow: "TANGO SÉQUESTRE · ACOMPTE 30 % PAR JALONS",
        s0Title: "La confiance<br/>se danse à deux.",
        s0Sub: "Transformez l'acompte de 30 % en séquestre structuré par jalons.",
        stats: [
          ["82 %", "des entreprises françaises subissent des retards"],
          ["42 j", "de retard moyen pour les indépendants"],
          ["53 %", "des freelances peinent à être payés à temps"],
        ],
        steps: ["01 Accord v1", "02 Acompte 30 %", "03 Livrable", "04 Libération"],
        s1Step: "ÉTAPE 01 / 04",
        s1Title: "Créez et scellez l'accord v1",
        s1Desc: "Découpez votre mission en jalons vérifiables. Une empreinte SHA-256 verrouille le périmètre et génère un lien client unique.",
        s1Badge: "Studio Moreau Design",
        s1Mission: "Refonte Identité & Système Design",
        s1Client: "Client · Maison Lumière SAS",
        s1TotalLbl: "VALEUR TOTALE",
        s1SplitLbl: "RÉPARTITION DES JALONS",
        s1Preset1: "30 / 40 / 30",
        s1Preset2: "50 / 50",
        s1Preset3: "100 %",
        m1: "J1 · Direction artistique",
        m2: "J2 · Design System Figma",
        m3: "J3 · Handoff & Sources",
        s1Btn: "Sceller v1 & générer le lien",
        s1BtnDone: "Accord v1 scellé · Lien prêt",
        s1LinkLbl: "LIEN INVITÉ",
        s2Step: "ÉTAPE 02 / 04",
        s2Title: "Acompte 30 % financé. Grand livre équilibré.",
        s2ClientHdr: "Espace Invité Client · Marc Lefèvre",
        s2NoSignup: "Zéro compte requis",
        s2PayLbl: "ACOMPTE INITIAL · JALON 1 (30 %)",
        s2PayNote: "Cantonné sur le Jalon 1 jusqu'à votre validation des livrables.",
        s2Btn: "Provisionner 3 600,00 €",
        s2BtnDone: "Acompte confirmé · Reçu prêt",
        s2LedgerHdr: "GRAND LIVRE À PARTIE DOUBLE",
        s2Balanced: "Débits = Crédits",
        s2Pending: "EN ATTENTE DU WEBHOOK PSP...",
        s2Secured: "PRINCIPAL SÉCURISÉ",
        s2Released: "PRINCIPAL LIBÉRÉ",
        s2Psp: "Cantonnement via PSP agréé UE · CMF art. L. 523-1",
        s3Step: "ÉTAPE 03 / 04",
        s3Title: "Livrez sur fonds vérifiés, face à vos critères",
        s3Desc: "Un jalon doit être financé à 100 % avant la soumission officielle. Chaque livrable est horodaté contre la checklist convenue.",
        s3Funded: "100 % Financé · 3 600,00 €",
        s3DeliverableTitle: "J1 · Direction artistique — Dépôt officiel",
        s3FilesLbl: "PIÈCES JOINTES HORODATÉES",
        s3CheckLbl: "CHECKLIST D'ACCEPTATION BINAIRE",
        checks: [
          "3 pistes typographiques & palette validée",
          "Grille de contraste accessible WCAG AA",
          "Exports vectoriels SVG & PDF inclus",
        ],
        s3Stamp: "Preuve horodatée · Client notifié",
        s4Step: "ÉTAPE 04 / 04",
        s4Title: "Validation claire. Libération immédiate.",
        s4ClientTitle: "Revue client · Maison Lumière",
        s4ClientSub: "3 choix transparents sur le Jalon 1",
        s4Approve: "Approuver & libérer",
        s4ApproveDone: "Jalon 1 approuvé",
        s4Revise: "Demander une révision",
        s4Dispute: "Ouvrir un litige",
        s4M2Call: "Jalon 2 · Appel de fonds prêt : 4 800,00 €",
        s4M2Sub: "Sécurisé avant le démarrage du Design System",
        outroTitle: "Sécurisé avant de démarrer.",
        outroSub: "Gratuit ≤ 1 000 €  ·  4,9 % → 2,9 % → 1,9 %  ·  Sandbox isolé",
        outroCta: "usetango.fr",
      }
    : {
        docTitle: "Tango Séquestre — End-to-End Workflow",
        s0Eyebrow: "TANGO SÉQUESTRE · 30% ACOMPTE BY MILESTONE",
        s0Title: "Trust takes two.<br/>So does getting paid.",
        s0Sub: "Productize the 30% acompte into structured milestone payment protection.",
        stats: [
          ["82%", "of French businesses suffer late payments"],
          ["42 d", "average payment delay for independents"],
          ["53%", "of freelancers struggle to get paid on time"],
        ],
        steps: ["01 Scope v1", "02 Fund 30%", "03 Deliver", "04 Release"],
        s1Step: "STEP 01 / 04",
        s1Title: "Create & seal<br/>scope v1",
        s1Desc: "Split your project into verifiable milestones. A SHA-256 hash locks the terms and generates a unique guest link.",
        s1Badge: "Studio Moreau Design",
        s1Mission: "Brand Identity & Design System",
        s1Client: "Client · Maison Lumière SAS",
        s1TotalLbl: "TOTAL VALUE",
        s1SplitLbl: "MILESTONE SPLIT",
        s1Preset1: "30 / 40 / 30",
        s1Preset2: "50 / 50",
        s1Preset3: "100%",
        m1: "M1 · Art Direction",
        m2: "M2 · Figma Design System",
        m3: "M3 · Handover & Sources",
        s1Btn: "Seal v1 & share guest link",
        s1BtnDone: "Agreement v1 sealed · Link ready",
        s1LinkLbl: "GUEST LINK",
        s2Step: "STEP 02 / 04",
        s2Title: "Client funds 30%. The ledger balances live.",
        s2ClientHdr: "Guest Client Portal · Marc Lefèvre",
        s2NoSignup: "Zero signup required",
        s2PayLbl: "INITIAL ACOMPTE · MILESTONE 1 (30%)",
        s2PayNote: "Ring-fenced to Milestone 1 until you approve deliverables.",
        s2Btn: "Fund €3,600.00",
        s2BtnDone: "Deposit confirmed · Receipt ready",
        s2LedgerHdr: "DOUBLE-ENTRY LEDGER",
        s2Balanced: "Debits = Credits",
        s2Pending: "AWAITING SIGNED PSP WEBHOOK...",
        s2Secured: "SECURED PRINCIPAL",
        s2Released: "RELEASED PRINCIPAL",
        s2Psp: "Safeguarded via EU-licensed PSP · CMF art. L. 523-1",
        s3Step: "STEP 03 / 04",
        s3Title: "Deliver against verified funds & clear criteria",
        s3Desc: "A milestone must be 100% funded before official submission. Every file is timestamped against your binary checklist.",
        s3Funded: "100% Funded · €3,600.00",
        s3DeliverableTitle: "M1 · Art Direction — Official Handover",
        s3FilesLbl: "TIMESTAMPED EVIDENCE",
        s3CheckLbl: "BINARY ACCEPTANCE CHECKLIST",
        checks: [
          "3 typography concepts & approved palette",
          "WCAG AA accessible contrast grid",
          "Vector SVG & PDF source exports",
        ],
        s3Stamp: "Evidence timestamped · Client notified",
        s4Step: "STEP 04 / 04",
        s4Title: "Clear approval. Immediate release.",
        s4ClientTitle: "Client review · Maison Lumière",
        s4ClientSub: "3 transparent choices on Milestone 1",
        s4Approve: "Approve & release",
        s4ApproveDone: "Milestone 1 approved",
        s4Revise: "Request changes",
        s4Dispute: "Open a dispute",
        s4M2Call: "Milestone 2 · Top-up call ready: €4,800.00",
        s4M2Sub: "Secured before Figma Design System starts",
        outroTitle: "Secured before work starts.",
        outroSub: "Free ≤ €1,000  ·  4.9% → 2.9% → 1.9%  ·  Isolated Sandbox",
        outroCta: "usetango.fr",
      };

  const renderStepper = (activeIdx, dark = false) => `
    <div class="stepper ${dark ? "stepper-dark" : ""}">
      ${copy.steps
        .map((label, i) => {
          const cls = i < activeIdx ? "done" : i === activeIdx ? "active" : "";
          const prefix = i < activeIdx ? "✓ " : "";
          return `${i > 0 ? '<span class="step-sep"></span>' : ""}<span class="step-node ${cls}">${prefix}${label}</span>`;
        })
        .join("")}
    </div>
  `;

  const extraCss = /* css */ `
    /* Scene 0: Intro */
    #s0 { z-index: 10; }
    .s0-wrap {
      position: relative;
      height: 100%;
      padding: 64px 80px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .s0-center {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 22px;
      max-width: 820px;
      margin-top: 12px;
    }
    .s0-title {
      font-size: 80px;
      line-height: 1.02;
      color: var(--ivory);
    }
    .s0-sub {
      font-size: 21px;
      color: var(--mist);
      max-width: 660px;
      line-height: 1.45;
    }
    .s0-stats {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 28px;
      border-top: 1px solid rgba(168, 173, 196, 0.22);
      padding-top: 26px;
    }
    .s0-stat {
      border-left: 3px solid var(--coral);
      padding-left: 18px;
      display: flex;
      flex-direction: column;
      gap: 5px;
    }
    .s0-stat-val {
      font-size: 36px;
      font-weight: 700;
      color: var(--peach);
      line-height: 1;
    }
    .s0-stat-lbl {
      font-size: 14px;
      color: var(--mist);
      line-height: 1.35;
    }

    /* Scene 1: Create & Seal v1 */
    #s1 { z-index: 11; }
    .split-layout {
      position: absolute;
      top: 106px;
      left: 48px;
      right: 48px;
      bottom: 48px;
      display: grid;
      grid-template-columns: 390px 1fr;
      gap: 44px;
      align-items: center;
    }
    .side-copy {
      display: flex;
      flex-direction: column;
      gap: 18px;
    }
    .side-title {
      font-size: 50px;
      line-height: 1.06;
      color: var(--navy);
    }
    .side-desc {
      font-size: 17px;
      line-height: 1.55;
      color: rgba(31, 36, 64, 0.8);
    }
    .win-body {
      padding: 26px 28px;
      display: flex;
      flex-direction: column;
      gap: 20px;
    }
    .mission-hdr {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 1px solid rgba(31, 36, 64, 0.12);
      padding-bottom: 16px;
    }
    .mission-title {
      font-size: 28px;
      color: var(--navy);
      margin-top: 4px;
    }
    .mission-client {
      font-size: 13.5px;
      color: var(--slate);
    }
    .total-box {
      text-align: right;
    }
    .total-lbl {
      font-size: 11.5px;
      color: var(--slate);
      letter-spacing: 0.09em;
    }
    .total-val {
      font-size: 32px;
      font-weight: 700;
      color: var(--navy);
      margin-top: 2px;
    }
    .preset-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .presets {
      display: flex;
      gap: 8px;
    }
    .preset-chip {
      padding: 6px 14px;
      border-radius: 3px;
      font-size: 13px;
      font-weight: 600;
      border: 1px solid rgba(31, 36, 64, 0.2);
      color: var(--slate);
      background: var(--alabaster);
    }
    .preset-chip.active {
      background: var(--navy);
      border-color: var(--navy);
      color: var(--ivory);
    }
    .split-bar {
      display: flex;
      height: 14px;
      border-radius: 3px;
      overflow: hidden;
      background: rgba(31, 36, 64, 0.08);
      gap: 3px;
    }
    .sb-seg { height: 100%; transform-origin: left center; }
    .sb-1 { width: 30%; background: var(--coral); }
    .sb-2 { width: 40%; background: var(--navy); }
    .sb-3 { width: 30%; background: #6B7290; }

    .ms-list {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .ms-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 13px 16px;
      background: var(--alabaster);
      border: 1px solid rgba(31, 36, 64, 0.14);
      border-radius: 4px;
    }
    .ms-left {
      display: flex;
      align-items: center;
      gap: 12px;
      font-size: 15px;
      font-weight: 600;
      color: var(--navy);
    }
    .ms-dot {
      width: 10px;
      height: 10px;
      border-radius: 2px;
    }
    .ms-amt {
      font-size: 16px;
      font-weight: 700;
      color: var(--navy);
    }
    .s1-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      padding-top: 6px;
    }
    .seal-box {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 10px 14px;
      background: var(--emerald-bg);
      border: 1px solid rgba(5, 150, 105, 0.35);
      border-radius: 4px;
      opacity: 0;
    }
    .seal-hash {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 12.5px;
      font-weight: 600;
      color: var(--emerald-deep);
    }
    .seal-link {
      font-size: 12px;
      color: var(--slate);
    }

    /* Scene 2: Split Fund + Ledger */
    #s2 { z-index: 12; }
    .s2-wrap {
      position: absolute;
      top: 96px;
      left: 48px;
      right: 48px;
      bottom: 44px;
      display: flex;
      flex-direction: column;
      gap: 24px;
    }
    .s2-head {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 20px;
    }
    .s2-title {
      font-size: 40px;
      color: var(--ivory);
      line-height: 1.08;
    }
    .s2-grid {
      flex: 1;
      display: grid;
      grid-template-columns: 1fr 116px 1.12fr;
      align-items: center;
      gap: 0;
    }
    .webhook-bridge {
      position: relative;
      height: 120px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
    }
    .wh-line {
      width: 100%;
      height: 2px;
      background: rgba(168, 173, 196, 0.28);
      position: relative;
      overflow: hidden;
    }
    .wh-fill {
      position: absolute;
      inset: 0;
      background: linear-gradient(90deg, var(--coral), var(--emerald-light));
      transform-origin: left center;
      transform: scaleX(0);
    }
    .wh-pill {
      position: absolute;
      top: 16px;
      padding: 5px 10px;
      background: var(--navy-deep);
      border: 1px solid rgba(242, 184, 128, 0.55);
      color: var(--peach);
      font-size: 11px;
      font-weight: 700;
      border-radius: 3px;
      letter-spacing: 0.06em;
      white-space: nowrap;
      opacity: 0;
    }
    .wh-sub {
      position: absolute;
      bottom: 20px;
      font-size: 11px;
      color: var(--emerald-light);
      font-weight: 600;
      opacity: 0;
      white-space: nowrap;
    }
    .pay-amount {
      font-size: 44px;
      font-weight: 700;
      color: var(--navy);
      line-height: 1.05;
    }
    .pay-methods {
      display: flex;
      gap: 10px;
    }
    .pm-chip {
      flex: 1;
      padding: 10px 12px;
      border-radius: 4px;
      font-size: 13px;
      font-weight: 600;
      text-align: center;
      border: 1px solid rgba(31, 36, 64, 0.2);
      color: var(--slate);
      background: var(--alabaster);
    }
    .pm-chip.active {
      border-color: var(--navy);
      background: rgba(31, 36, 64, 0.06);
      color: var(--navy);
    }
    .ledger-kpis {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px;
    }
    .kpi-box {
      padding: 16px 18px;
      background: rgba(250, 246, 240, 0.05);
      border: 1px solid rgba(168, 173, 196, 0.22);
      border-radius: 4px;
    }
    .kpi-lbl {
      font-size: 11.5px;
      color: var(--mist);
      letter-spacing: 0.08em;
    }
    .kpi-val {
      font-size: 32px;
      font-weight: 700;
      margin-top: 6px;
    }
    .j-line {
      padding: 14px 16px;
      background: rgba(250, 246, 240, 0.05);
      border: 1px solid rgba(168, 173, 196, 0.22);
      border-radius: 4px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      opacity: 0;
    }
    .j-tag {
      padding: 3px 8px;
      border-radius: 3px;
      font-size: 11.5px;
      font-weight: 700;
      letter-spacing: 0.05em;
    }
    .j-dr { background: rgba(242, 184, 128, 0.2); color: var(--peach); }
    .j-cr { background: rgba(6, 78, 59, 0.8); color: #6EE7B7; }
    .j-acct { font-size: 12.5px; color: var(--ivory); }
    .j-amt { font-size: 15px; font-weight: 700; color: #FFFFFF; white-space: nowrap; }

    /* Scene 3: Deliver Evidence */
    #s3 { z-index: 13; }
    .file-chips {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }
    .file-chip {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 14px 16px;
      background: var(--alabaster);
      border: 1px solid rgba(31, 36, 64, 0.16);
      border-radius: 4px;
    }
    .file-icon {
      width: 36px;
      height: 36px;
      border-radius: 4px;
      background: rgba(31, 36, 64, 0.08);
      display: flex;
      align-items: center;
      justify-content: center;
      color: var(--navy);
      flex-shrink: 0;
    }
    .check-row {
      display: flex;
      align-items: center;
      gap: 14px;
      padding: 14px 16px;
      background: #FFFFFF;
      border: 1px solid rgba(31, 36, 64, 0.15);
      border-radius: 4px;
      font-size: 15.5px;
      font-weight: 500;
      color: var(--navy);
    }
    .check-box {
      width: 24px;
      height: 24px;
      border-radius: 4px;
      border: 2px solid rgba(31, 36, 64, 0.28);
      display: flex;
      align-items: center;
      justify-content: center;
      color: #FFFFFF;
      flex-shrink: 0;
      background: #FFFFFF;
    }
    .check-box.checked {
      background: var(--emerald);
      border-color: var(--emerald);
    }

    /* Scene 4: Approve & Release */
    #s4 { z-index: 14; }
    .s4-grid {
      flex: 1;
      display: grid;
      grid-template-columns: 0.92fr 1.18fr;
      gap: 32px;
      align-items: center;
    }
    .choice-btn {
      width: 100%;
      padding: 16px 20px;
      border-radius: 4px;
      font-size: 16px;
      font-weight: 600;
      display: flex;
      align-items: center;
      justify-content: space-between;
      border: 1px solid rgba(31, 36, 64, 0.18);
      background: var(--alabaster);
      color: var(--navy);
    }
    .choice-btn.primary {
      background: var(--emerald);
      border-color: var(--emerald);
      color: #FFFFFF;
    }
    .m2-toast {
      padding: 15px 18px;
      background: rgba(242, 184, 128, 0.14);
      border: 1px solid rgba(242, 184, 128, 0.45);
      border-left: 4px solid var(--peach);
      border-radius: 4px;
      display: flex;
      flex-direction: column;
      gap: 3px;
      opacity: 0;
    }

    /* Scene 5: Outro */
    #s5 { z-index: 15; }
    .outro-wrap {
      height: 100%;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      gap: 24px;
      padding: 60px;
    }
    .outro-title {
      font-size: 70px;
      color: var(--ivory);
    }
    .outro-sub {
      font-size: 16px;
      color: var(--peach);
      letter-spacing: 0.04em;
    }
  `;

  const bodyHtml = `
    <!-- SCENE 0: INTRO (0.0 - 4.4s) -->
    <section id="s0" class="scene bg-navy bg-grid-dark">
      <div class="s0-wrap">
        <div id="s0-top" class="eyebrow" style="color: var(--peach);">
          <span class="eyebrow-dot"></span>
          <span>${copy.s0Eyebrow}</span>
        </div>

        <div class="s0-center">
          <div id="s0-logo">${tangoLoopSvg({ idPrefix: "intro", width: 108, height: 74, variant: "dark" })}</div>
          <h1 id="s0-title" class="editorial s0-title">${copy.s0Title}</h1>
          <p id="s0-sub" class="s0-sub">${copy.s0Sub}</p>
        </div>

        <div class="s0-stats">
          ${copy.stats
            .map(
              ([val, lbl], i) => `
            <div id="s0-st-${i}" class="s0-stat">
              <span class="mono s0-stat-val">${val}</span>
              <span class="s0-stat-lbl">${lbl}</span>
            </div>`
            )
            .join("")}
        </div>
      </div>
    </section>

    <!-- SCENE 1: CREATE & SEAL V1 (4.0 - 10.4s) -->
    <section id="s1" class="scene bg-ivory bg-grid-light">
      <div class="scene-chrome">
        <div class="brand-mini" style="color: var(--navy);">
          ${tangoLoopSvg({ idPrefix: "c1", width: 38, height: 26, variant: "light" })}
          <span>Tango</span>
        </div>
        ${renderStepper(0, false)}
      </div>

      <div class="split-layout">
        <div class="side-copy">
          <span id="s1-eyebrow" class="eyebrow" style="color: var(--coral);">
            <span class="eyebrow-dot"></span>${copy.s1Step}
          </span>
          <h2 id="s1-title" class="editorial side-title">${copy.s1Title}</h2>
          <p id="s1-desc" class="side-desc">${copy.s1Desc}</p>
        </div>

        <div id="s1-win" class="app-window">
          <div class="win-bar">
            <div class="win-dots"><i></i><i></i><i></i></div>
            <div class="win-url">${LOCK_SVG} usetango.fr/app/sequestres/new</div>
            <span class="pill pill-ivory" style="padding: 4px 10px; font-size: 11px;">${copy.s1Badge}</span>
          </div>
          <div class="win-body">
            <div class="mission-hdr">
              <div>
                <div class="mono mission-client">${copy.s1Client}</div>
                <div class="editorial mission-title">${copy.s1Mission}</div>
              </div>
              <div class="total-box">
                <div class="mono total-lbl">${copy.s1TotalLbl}</div>
                <div class="mono total-val">${isFr ? "12\u202f000\u00a0€" : "€12,000"}</div>
              </div>
            </div>

            <div class="preset-row">
              <span class="mono" style="font-size: 12px; color: var(--slate); letter-spacing: 0.08em;">${copy.s1SplitLbl}</span>
              <div class="presets">
                <span class="mono preset-chip active">${copy.s1Preset1}</span>
                <span class="mono preset-chip">${copy.s1Preset2}</span>
                <span class="mono preset-chip">${copy.s1Preset3}</span>
              </div>
            </div>

            <div class="split-bar">
              <div id="sb-1" class="sb-seg sb-1"></div>
              <div id="sb-2" class="sb-seg sb-2"></div>
              <div id="sb-3" class="sb-seg sb-3"></div>
            </div>

            <div class="ms-list">
              <div id="ms-1" class="ms-row">
                <span class="ms-left"><span class="ms-dot" style="background: var(--coral);"></span>${copy.m1}</span>
                <span class="mono ms-amt">${isFr ? "30 % · 3\u202f600\u00a0€" : "30% · €3,600"}</span>
              </div>
              <div id="ms-2" class="ms-row">
                <span class="ms-left"><span class="ms-dot" style="background: var(--navy);"></span>${copy.m2}</span>
                <span class="mono ms-amt">${isFr ? "40 % · 4\u202f800\u00a0€" : "40% · €4,800"}</span>
              </div>
              <div id="ms-3" class="ms-row">
                <span class="ms-left"><span class="ms-dot" style="background: var(--slate);"></span>${copy.m3}</span>
                <span class="mono ms-amt">${isFr ? "30 % · 3\u202f600\u00a0€" : "30% · €3,600"}</span>
              </div>
            </div>

            <div class="s1-footer">
              <div id="s1-seal" class="seal-box">
                <span class="mono seal-hash">${LOCK_SVG} SHA-256 · 8f4d9c…21a7</span>
                <span class="mono seal-link">${copy.s1LinkLbl}: usetango.fr/s/ml-8f4d9c</span>
              </div>
              <div id="s1-btn" class="btn btn-coral">${copy.s1Btn}</div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- SCENE 2: FUND 30% ACOMPTE + LIVE LEDGER (10.0 - 17.4s) -->
    <section id="s2" class="scene bg-navy bg-grid-dark">
      <div class="scene-chrome">
        <div class="brand-mini" style="color: var(--ivory);">
          ${tangoLoopSvg({ idPrefix: "c2", width: 38, height: 26, variant: "dark" })}
          <span>Tango</span>
        </div>
        ${renderStepper(1, true)}
      </div>

      <div class="s2-wrap">
        <div id="s2-head" class="s2-head">
          <div>
            <span class="eyebrow" style="color: var(--peach); margin-bottom: 8px;">
              <span class="eyebrow-dot"></span>${copy.s2Step}
            </span>
            <h2 class="editorial s2-title">${copy.s2Title}</h2>
          </div>
          <span class="pill pill-dark" style="font-size: 12px;">${SHIELD_SVG} ${copy.s2Psp}</span>
        </div>

        <div class="s2-grid">
          <!-- Left: Client Guest Portal -->
          <div id="s2-client" class="app-window">
            <div class="win-bar">
              <div class="win-dots"><i></i><i></i><i></i></div>
              <div class="win-url">${LOCK_SVG} /s/ml-8f4d9c</div>
              <span class="pill pill-coral" style="padding: 3px 9px; font-size: 10.5px;">${copy.s2NoSignup}</span>
            </div>
            <div class="win-body" style="gap: 20px;">
              <div class="mono" style="font-size: 12.5px; color: var(--slate);">${copy.s2ClientHdr}</div>
              <div>
                <div class="mono" style="font-size: 12px; color: var(--coral); font-weight: 700; letter-spacing: 0.08em;">${copy.s2PayLbl}</div>
                <div class="mono pay-amount" style="margin-top: 6px;">${isFr ? "3\u202f600,00\u00a0€" : "€3,600.00"}</div>
                <p style="font-size: 14px; color: rgba(31,36,64,0.75); margin-top: 8px; line-height: 1.45;">${copy.s2PayNote}</p>
              </div>
              <div class="pay-methods">
                <div class="mono pm-chip active">CB / Visa · Mastercard</div>
                <div class="mono pm-chip">SEPA</div>
              </div>
              <div id="s2-btn" class="btn btn-coral" style="width: 100%; padding: 15px;">${copy.s2Btn}</div>
            </div>
          </div>

          <!-- Center: Webhook pulse -->
          <div class="webhook-bridge">
            <div id="wh-pill" class="mono wh-pill">HMAC 200</div>
            <div class="wh-line"><div id="wh-fill" class="wh-fill"></div></div>
            <div id="wh-sub" class="mono wh-sub">✓ WEBHOOK</div>
          </div>

          <!-- Right: Double-Entry Ledger -->
          <div id="s2-ledger" class="app-window-dark">
            <div class="win-bar win-bar-dark">
              <span class="mono" style="font-size: 12px; color: var(--peach); font-weight: 700; letter-spacing: 0.08em;">${copy.s2LedgerHdr}</span>
              <span id="s2-bal-badge" class="pill pill-emerald-dark" style="padding: 3px 10px; font-size: 11px;">✓ ${copy.s2Balanced}</span>
            </div>
            <div class="win-body" style="gap: 18px;">
              <div class="ledger-kpis">
                <div class="kpi-box">
                  <div class="mono kpi-lbl">${copy.s2Secured}</div>
                  <div id="s2-sec-val" class="mono kpi-val" style="color: var(--peach);">${isFr ? "0,00\u00a0€" : "€0.00"}</div>
                </div>
                <div class="kpi-box">
                  <div class="mono kpi-lbl">${copy.s2Released}</div>
                  <div class="mono kpi-val" style="color: var(--emerald-light);">${isFr ? "0,00\u00a0€" : "€0.00"}</div>
                </div>
              </div>

              <div style="display: flex; align-items: center; justify-content: space-between;">
                <span id="s2-event" class="mono" style="font-size: 12px; color: var(--mist);">${copy.s2Pending}</span>
                <span id="s2-status" class="pill pill-peach-dark" style="padding: 3px 9px; font-size: 11px;">ACCEPTED · v1</span>
              </div>

              <div style="display: flex; flex-direction: column; gap: 10px; min-height: 116px;">
                <div id="jl-1" class="j-line">
                  <div style="display:flex; align-items:center; gap:10px; min-width:0;">
                    <span class="mono j-tag j-dr">DEBIT</span>
                    <span class="mono j-acct">PSP_SAFEGUARDED_FUNDS</span>
                  </div>
                  <span class="mono j-amt">${isFr ? "3\u202f600,00\u00a0€" : "€3,600.00"}</span>
                </div>
                <div id="jl-2" class="j-line">
                  <div style="display:flex; align-items:center; gap:10px; min-width:0;">
                    <span class="mono j-tag j-cr">CREDIT</span>
                    <span class="mono j-acct">SEQUESTRE_OBLIGATION</span>
                  </div>
                  <span class="mono j-amt">${isFr ? "3\u202f600,00\u00a0€" : "€3,600.00"}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- SCENE 3: DELIVER EVIDENCE (17.0 - 23.0s) -->
    <section id="s3" class="scene bg-ivory bg-grid-light">
      <div class="scene-chrome">
        <div class="brand-mini" style="color: var(--navy);">
          ${tangoLoopSvg({ idPrefix: "c3", width: 38, height: 26, variant: "light" })}
          <span>Tango</span>
        </div>
        ${renderStepper(2, false)}
      </div>

      <div class="split-layout">
        <div class="side-copy">
          <span id="s3-eyebrow" class="eyebrow" style="color: var(--coral);">
            <span class="eyebrow-dot"></span>${copy.s3Step}
          </span>
          <h2 id="s3-title" class="editorial side-title">${copy.s3Title}</h2>
          <p id="s3-desc" class="side-desc">${copy.s3Desc}</p>
        </div>

        <div id="s3-win" class="app-window">
          <div class="win-bar">
            <div class="win-dots"><i></i><i></i><i></i></div>
            <span class="mono" style="font-size: 12px; color: var(--slate);">Maison Lumière SAS · v1</span>
            <span class="pill pill-emerald" style="padding: 4px 10px; font-size: 11px;">✓ ${copy.s3Funded}</span>
          </div>
          <div class="win-body" style="gap: 18px;">
            <div class="editorial" style="font-size: 28px; color: var(--navy);">${copy.s3DeliverableTitle}</div>

            <div>
              <div class="mono" style="font-size: 11.5px; color: var(--slate); letter-spacing: 0.08em; margin-bottom: 10px;">${copy.s3FilesLbl}</div>
              <div class="file-chips">
                <div id="f-1" class="file-chip">
                  <div class="file-icon">${FILE_SVG}</div>
                  <div>
                    <div style="font-size: 14px; font-weight: 600;">Direction_Artistique_v1.pdf</div>
                    <div class="mono" style="font-size: 11.5px; color: var(--slate);">14.2 MB · SHA-256</div>
                  </div>
                </div>
                <div id="f-2" class="file-chip">
                  <div class="file-icon" style="background: rgba(232,93,61,0.12); color: var(--coral);">${FILE_SVG}</div>
                  <div>
                    <div style="font-size: 14px; font-weight: 600;">figma.com/file/lumiere-da</div>
                    <div class="mono" style="font-size: 11.5px; color: var(--slate);">Snapshot · v1.4</div>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <div class="mono" style="font-size: 11.5px; color: var(--slate); letter-spacing: 0.08em; margin-bottom: 10px;">${copy.s3CheckLbl}</div>
              <div style="display:flex; flex-direction:column; gap:10px;">
                ${copy.checks
                  .map(
                    (txt, i) => `
                  <div id="chk-row-${i}" class="check-row">
                    <div id="chk-box-${i}" class="check-box">${CHECK_SVG}</div>
                    <span>${txt}</span>
                  </div>`
                  )
                  .join("")}
              </div>
            </div>

            <div id="s3-stamp" style="display:flex; justify-content:space-between; align-items:center; padding-top:4px; opacity:0;">
              <span class="pill pill-emerald" style="font-size: 13px; padding: 8px 14px;">✓ ${copy.s3Stamp}</span>
              <span class="mono" style="font-size: 12px; color: var(--slate);">UTC 14:22:08</span>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- SCENE 4: APPROVE & RELEASE (22.6 - 27.0s) -->
    <section id="s4" class="scene bg-navy bg-grid-dark">
      <div class="scene-chrome">
        <div class="brand-mini" style="color: var(--ivory);">
          ${tangoLoopSvg({ idPrefix: "c4", width: 38, height: 26, variant: "dark" })}
          <span>Tango</span>
        </div>
        ${renderStepper(3, true)}
      </div>

      <div class="s2-wrap">
        <div id="s4-head">
          <span class="eyebrow" style="color: var(--peach); margin-bottom: 8px;">
            <span class="eyebrow-dot"></span>${copy.s4Step}
          </span>
          <h2 class="editorial s2-title">${copy.s4Title}</h2>
        </div>

        <div class="s4-grid">
          <div id="s4-client" class="app-window">
            <div class="win-bar">
              <div class="win-dots"><i></i><i></i><i></i></div>
              <div class="win-url">${LOCK_SVG} /s/ml-8f4d9c</div>
              <span id="s4-client-badge" class="pill pill-peach" style="padding: 3px 9px; font-size: 10.5px;">IN_REVIEW</span>
            </div>
            <div class="win-body" style="gap: 14px;">
              <div>
                <div class="editorial" style="font-size: 26px; color: var(--navy);">${copy.s4ClientTitle}</div>
                <div style="font-size: 14px; color: var(--slate); margin-top: 2px;">${copy.s4ClientSub}</div>
              </div>
              <div id="s4-approve" class="choice-btn primary">
                <span id="s4-approve-lbl">${copy.s4Approve}</span>
                <span>${CHECK_SVG}</span>
              </div>
              <div class="choice-btn">
                <span>${copy.s4Revise}</span>
                <span class="mono" style="font-size: 12px; color: var(--slate);">→</span>
              </div>
              <div class="choice-btn">
                <span>${copy.s4Dispute}</span>
                <span class="mono" style="font-size: 12px; color: var(--slate);">/ops</span>
              </div>
            </div>
          </div>

          <div id="s4-ledger" class="app-window-dark">
            <div class="win-bar win-bar-dark">
              <span class="mono" style="font-size: 12px; color: var(--peach); font-weight: 700;">${copy.s2LedgerHdr}</span>
              <span id="s4-badge" class="pill pill-peach-dark" style="padding: 3px 10px; font-size: 11px;">HOLD ACTIVE</span>
            </div>
            <div class="win-body" style="gap: 16px;">
              <div class="ledger-kpis">
                <div class="kpi-box">
                  <div class="mono kpi-lbl">${copy.s2Secured}</div>
                  <div id="s4-sec-val" class="mono kpi-val" style="color: var(--peach);">${isFr ? "3\u202f600,00\u00a0€" : "€3,600.00"}</div>
                </div>
                <div class="kpi-box" id="s4-rel-box">
                  <div class="mono kpi-lbl">${copy.s2Released}</div>
                  <div id="s4-rel-val" class="mono kpi-val" style="color: var(--emerald-light);">${isFr ? "0,00\u00a0€" : "€0.00"}</div>
                </div>
              </div>

              <div style="display:flex; flex-direction:column; gap:10px;">
                <div id="rjl-1" class="j-line">
                  <div style="display:flex; align-items:center; gap:10px;">
                    <span class="mono j-tag j-dr">DEBIT</span>
                    <span class="mono j-acct">SEQUESTRE_OBLIGATION</span>
                  </div>
                  <span class="mono j-amt">${isFr ? "3\u202f600,00\u00a0€" : "€3,600.00"}</span>
                </div>
                <div id="rjl-2" class="j-line">
                  <div style="display:flex; align-items:center; gap:10px;">
                    <span class="mono j-tag j-cr">CREDIT</span>
                    <span class="mono j-acct">FREELANCER_PAYOUT</span>
                  </div>
                  <span class="mono j-amt">${isFr ? "3\u202f600,00\u00a0€" : "€3,600.00"}</span>
                </div>
              </div>

              <div id="s4-m2" class="m2-toast">
                <span class="mono" style="font-size: 13.5px; font-weight: 700; color: var(--peach);">→ ${copy.s4M2Call}</span>
                <span style="font-size: 13px; color: var(--mist);">${copy.s4M2Sub}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- SCENE 5: OUTRO (26.6 - 30.0s) -->
    <section id="s5" class="scene bg-navy bg-grid-dark">
      <div class="outro-wrap">
        <div id="s5-logo">${tangoLoopSvg({ idPrefix: "outro", width: 132, height: 90, variant: "dark" })}</div>
        <h2 id="s5-title" class="editorial outro-title">${copy.outroTitle}</h2>
        <div id="s5-sub" class="mono outro-sub">${copy.outroSub}</div>
        <div id="s5-cta" class="pill pill-coral-dark" style="font-size: 15px; padding: 10px 22px; margin-top: 8px; letter-spacing: 0.08em;">${copy.outroCta}</div>
      </div>
    </section>
  `;

  const renderScript = /* js */ `
    const IS_FR = ${isFr};
    const COPY = ${JSON.stringify({
      s1Btn: copy.s1Btn,
      s1BtnDone: copy.s1BtnDone,
      s2Btn: copy.s2Btn,
      s2BtnDone: copy.s2BtnDone,
      s2Pending: copy.s2Pending,
      s4Approve: copy.s4Approve,
      s4ApproveDone: copy.s4ApproveDone,
    })};

    window.__setTime = function(t) {
      hideCursor();

      // Scene 0: 0.0 -> 4.35
      const t0 = setScene('s0', t, 0, 4.35, 0, 0.35);
      if (t0 >= 0) {
        reveal('s0-top', t0, 0.05, 0.45, 14);
        animateLogo('intro', t0, 0.12, 1.15);
        reveal('s0-title', t0, 0.35, 0.72, 26);
        reveal('s0-sub', t0, 0.65, 0.65, 18);
        reveal('s0-st-0', t0, 1.05, 0.55, 18);
        reveal('s0-st-1', t0, 1.25, 0.55, 18);
        reveal('s0-st-2', t0, 1.45, 0.55, 18);
      }

      // Scene 1: 4.0 -> 10.4
      const t1 = setScene('s1', t, 4.0, 10.4, 0.38, 0.36);
      if (t1 >= 0) {
        reveal('s1-eyebrow', t1, 0.12, 0.45, 14);
        reveal('s1-title', t1, 0.22, 0.62, 22);
        reveal('s1-desc', t1, 0.42, 0.6, 16);
        reveal('s1-win', t1, 0.25, 0.68, 28, 0, 0.98);

        $('sb-1').style.transform = 'scaleX(' + easeExpo(prog(t1, 0.9, 1.6)).toFixed(4) + ')';
        $('sb-2').style.transform = 'scaleX(' + easeExpo(prog(t1, 1.15, 1.85)).toFixed(4) + ')';
        $('sb-3').style.transform = 'scaleX(' + easeExpo(prog(t1, 1.4, 2.1)).toFixed(4) + ')';

        reveal('ms-1', t1, 1.1, 0.48, 12);
        reveal('ms-2', t1, 1.38, 0.48, 12);
        reveal('ms-3', t1, 1.66, 0.48, 12);

        const clickAt = 4.1; // global 8.1s
        const btn = $('s1-btn');
        const clicked = t1 >= clickAt;
        btn.className = clicked ? 'btn btn-emerald' : 'btn btn-coral';
        btn.textContent = clicked ? '✓ ' + COPY.s1BtnDone : COPY.s1Btn;
        const press = (t1 >= clickAt - 0.08 && t1 < clickAt + 0.12) ? 0.96 : 1;
        btn.style.transform = 'scale(' + press + ')';

        if (clicked) {
          pop('s1-seal', t1, clickAt + 0.08, 0.5);
        } else {
          $('s1-seal').style.opacity = '0';
        }

        // Cursor glide to s1-btn
        if (t1 >= 2.8 && t1 <= 5.5) {
          const r = btn.getBoundingClientRect();
          const tx = r.left + r.width * 0.52;
          const ty = r.top + r.height * 0.55;
          const move = easeInOut(prog(t1, 2.9, clickAt - 0.12));
          const cx = lerp(tx + 140, tx, move);
          const cy = lerp(ty + 90, ty, move);
          const cop = Math.min(prog(t1, 2.8, 3.1), 1 - prog(t1, 5.0, 5.45));
          const cs = (t1 >= clickAt - 0.06 && t1 <= clickAt + 0.12) ? 0.86 : 1;
          setCursor(cx, cy, cop, cs);
          setRipple(tx, ty, t1, clickAt, '#059669');
        }
      }

      // Scene 2: 10.05 -> 17.35
      const t2 = setScene('s2', t, 10.05, 17.35, 0.38, 0.36);
      if (t2 >= 0) {
        reveal('s2-head', t2, 0.1, 0.55, 16);
        reveal('s2-client', t2, 0.25, 0.62, 0, -24);
        reveal('s2-ledger', t2, 0.35, 0.62, 0, 24);

        const clickAt = 3.35; // global 13.4s
        const btn = $('s2-btn');
        const clicked = t2 >= clickAt;
        btn.className = clicked ? 'btn btn-emerald' : 'btn btn-coral';
        btn.style.width = '100%';
        btn.style.padding = '15px';
        btn.textContent = clicked ? '✓ ' + COPY.s2BtnDone : COPY.s2Btn;
        btn.style.transform = (t2 >= clickAt - 0.08 && t2 < clickAt + 0.12) ? 'scale(0.97)' : 'scale(1)';

        // Webhook transit 3.45 -> 4.45 (global 13.5 -> 14.5s)
        const whP = easeInOut(prog(t2, clickAt + 0.12, clickAt + 1.05));
        $('wh-fill').style.transform = 'scaleX(' + whP.toFixed(4) + ')';
        const whPill = $('wh-pill');
        whPill.style.opacity = easeOut(prog(t2, clickAt + 0.1, clickAt + 0.45)).toFixed(4);
        whPill.style.transform = 'translateY(' + lerp(8, 0, easeOut(prog(t2, clickAt + 0.1, clickAt + 0.45))).toFixed(1) + 'px)';
        $('wh-sub').style.opacity = easeOut(prog(t2, clickAt + 0.9, clickAt + 1.2)).toFixed(4);

        // Ledger posting at 4.45 (global 14.5s)
        const postAt = clickAt + 1.1;
        const countP = easeExpo(prog(t2, postAt, postAt + 0.95));
        $('s2-sec-val').textContent = fmtEur(3600 * countP, IS_FR, 2);

        if (t2 >= postAt) {
          $('s2-event').textContent = 'FUNDING_CONFIRMED · HMAC Webhook';
          $('s2-event').style.color = '#F2B880';
          const st = $('s2-status');
          st.className = 'pill pill-emerald-dark';
          st.style.padding = '3px 9px';
          st.style.fontSize = '11px';
          st.textContent = 'FUNDED_ACTIVE';
          reveal('jl-1', t2, postAt + 0.05, 0.45, 14);
          reveal('jl-2', t2, postAt + 0.25, 0.45, 14);
        } else {
          $('s2-event').textContent = COPY.s2Pending;
          $('s2-event').style.color = '#A8ADC4';
          const st = $('s2-status');
          st.className = 'pill pill-peach-dark';
          st.style.padding = '3px 9px';
          st.style.fontSize = '11px';
          st.textContent = 'ACCEPTED · v1';
          $('jl-1').style.opacity = '0';
          $('jl-2').style.opacity = '0';
        }

        if (t2 >= 2.0 && t2 <= 4.6) {
          const r = btn.getBoundingClientRect();
          const tx = r.left + r.width * 0.52;
          const ty = r.top + r.height * 0.55;
          const move = easeInOut(prog(t2, 2.1, clickAt - 0.12));
          const cx = lerp(tx - 110, tx, move);
          const cy = lerp(ty + 90, ty, move);
          const cop = Math.min(prog(t2, 2.0, 2.3), 1 - prog(t2, 4.15, 4.55));
          const cs = (t2 >= clickAt - 0.06 && t2 <= clickAt + 0.12) ? 0.86 : 1;
          setCursor(cx, cy, cop, cs);
          setRipple(tx, ty, t2, clickAt, '#059669');
        }
      }

      // Scene 3: 17.0 -> 23.0
      const t3 = setScene('s3', t, 17.0, 23.0, 0.38, 0.36);
      if (t3 >= 0) {
        reveal('s3-eyebrow', t3, 0.1, 0.45, 14);
        reveal('s3-title', t3, 0.2, 0.6, 22);
        reveal('s3-desc', t3, 0.4, 0.58, 16);
        reveal('s3-win', t3, 0.22, 0.65, 24, 0, 0.98);
        reveal('f-1', t3, 0.75, 0.45, 12);
        reveal('f-2', t3, 0.98, 0.45, 12);

        const tickTimes = [2.2, 3.0, 3.8]; // global 19.2, 20.0, 20.8s
        tickTimes.forEach((tt, idx) => {
          reveal('chk-row-' + idx, t3, 1.15 + idx * 0.18, 0.42, 10);
          const box = $('chk-box-' + idx);
          const row = $('chk-row-' + idx);
          const done = t3 >= tt;
          box.className = done ? 'check-box checked' : 'check-box';
          box.style.transform = done ? 'scale(' + lerp(1.22, 1, easeOut(prog(t3, tt, tt + 0.25))).toFixed(3) + ')' : 'scale(1)';
          row.style.background = done ? '#F0FDF9' : '#FFFFFF';
          row.style.borderColor = done ? 'rgba(5,150,105,0.32)' : 'rgba(31,36,64,0.15)';
        });

        if (t3 >= 4.4) { // global 21.4s
          reveal('s3-stamp', t3, 4.4, 0.48, 12);
        } else {
          $('s3-stamp').style.opacity = '0';
        }
      }

      // Scene 4: 22.65 -> 26.95
      const t4 = setScene('s4', t, 22.65, 26.95, 0.38, 0.38);
      if (t4 >= 0) {
        reveal('s4-head', t4, 0.08, 0.5, 14);
        reveal('s4-client', t4, 0.2, 0.58, 0, -20);
        reveal('s4-ledger', t4, 0.28, 0.58, 0, 20);

        const clickAt = 1.65; // global 24.3s
        const btn = $('s4-approve');
        const clicked = t4 >= clickAt;
        $('s4-approve-lbl').textContent = clicked ? COPY.s4ApproveDone : COPY.s4Approve;
        btn.style.transform = (t4 >= clickAt - 0.06 && t4 < clickAt + 0.12) ? 'scale(0.97)' : 'scale(1)';
        btn.style.boxShadow = clicked ? '0 0 0 3px rgba(52,211,153,0.45)' : 'none';

        const relP = easeExpo(prog(t4, clickAt + 0.15, clickAt + 0.95));
        $('s4-sec-val').textContent = fmtEur(3600 * (1 - relP), IS_FR, 2);
        $('s4-rel-val').textContent = fmtEur(3600 * relP, IS_FR, 2);

        const badge = $('s4-badge');
        const cBadge = $('s4-client-badge');
        if (clicked) {
          cBadge.className = 'pill pill-emerald';
          cBadge.style.padding = '3px 9px';
          cBadge.style.fontSize = '10.5px';
          cBadge.textContent = '✓ APPROVED';
          badge.className = 'pill pill-emerald-dark';
          badge.style.padding = '3px 10px';
          badge.style.fontSize = '11px';
          badge.textContent = 'M1_RELEASED → M2_CALL';
          reveal('rjl-1', t4, clickAt + 0.2, 0.4, 10);
          reveal('rjl-2', t4, clickAt + 0.35, 0.4, 10);
          reveal('s4-m2', t4, clickAt + 0.65, 0.48, 12);
        } else {
          cBadge.className = 'pill pill-peach';
          cBadge.style.padding = '3px 9px';
          cBadge.style.fontSize = '10.5px';
          cBadge.textContent = 'IN_REVIEW';
          badge.className = 'pill pill-peach-dark';
          badge.style.padding = '3px 10px';
          badge.style.fontSize = '11px';
          badge.textContent = 'HOLD ACTIVE';
          $('rjl-1').style.opacity = '0';
          $('rjl-2').style.opacity = '0';
          $('s4-m2').style.opacity = '0';
        }

        if (t4 >= 0.65 && t4 <= 2.9) {
          const r = btn.getBoundingClientRect();
          const tx = r.left + r.width * 0.48;
          const ty = r.top + r.height * 0.52;
          const move = easeInOut(prog(t4, 0.72, clickAt - 0.1));
          const cx = lerp(tx + 95, tx, move);
          const cy = lerp(ty + 110, ty, move);
          const cop = Math.min(prog(t4, 0.65, 0.9), 1 - prog(t4, 2.45, 2.85));
          const cs = (t4 >= clickAt - 0.06 && t4 <= clickAt + 0.12) ? 0.86 : 1;
          setCursor(cx, cy, cop, cs);
          setRipple(tx, ty, t4, clickAt, '#34D399');
        }
      }

      // Scene 5: 26.6 -> 30.0
      const t5 = setScene('s5', t, 26.6, 30.1, 0.42, 0);
      if (t5 >= 0) {
        animateLogo('outro', t5, 0.1, 1.0);
        reveal('s5-title', t5, 0.35, 0.65, 22);
        reveal('s5-sub', t5, 0.68, 0.55, 16);
        pop('s5-cta', t5, 0.98, 0.48);
      }
    };
  `;

  return wrapDocument({
    title: copy.docTitle,
    extraCss,
    bodyHtml,
    renderScript,
  });
}
