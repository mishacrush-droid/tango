// Video 3: Tango Copilot (Contract Radar, Scope-to-Séquestre, Relances) & Upcoming Tango Salaire (26.0s, FR & EN)
import {
  CHECK_SVG,
  FILE_SVG,
  SHIELD_SVG,
  SPARK_SVG,
  tangoLoopSvg,
  wrapDocument,
} from "./shared-styles.mjs";

export function buildCopilotHtml(locale = "fr") {
  const isFr = locale === "fr";

  const copy = isFr
    ? {
        docTitle: "Tango Copilot & Vision Tango Salaire",
        s0Eyebrow: "TANGO COPILOT · IA SOUS CONTRÔLE HUMAIN",
        s0Title: "Avant de signer.<br/>Et après avoir encaissé.",
        s0Sub: "Détectez les clauses risquées, structurez vos jalons et préparez des relances factuelles — toujours sous votre validation.",
        s0AiBadge: "Règlement (UE) AI Act · art. 50 · Consultatif uniquement",
        s1Tag: "01 · CONTRACT RADAR",
        s1Title: "Repérez les clauses à risque avant de signer.",
        s1File: "Contrat_Agence_Horizon.pdf",
        s1DocLines: [
          ["Art. 4 — Propriété intellectuelle", "Cession exclusive, irrévocable et illimitée de tous droits et sources…"],
          ["Art. 5 — Validation et corrections", "Toutes les révisions jusqu'à satisfaction complète, sans facturation…"],
          ["Art. 6 — Conditions de règlement", "Factures payables à 90 jours fin de mois. Aucun acompte au démarrage…"],
        ],
        flags: [
          ["ÉLEVÉ", "coral", "Cession PI illimitée", "CPI art. L. 131-3", "Redline : limiter durée, territoire et usages"],
          ["MOYEN", "peach", "Révisions illimitées", "C. com. art. L. 442-1", "Redline : 2 cycles de retours inclus par jalon"],
          ["ÉLEVÉ", "coral", "Délai 90 j fin de mois", "C. com. art. L. 441-10", "Redline : plafond légal 60 j + acompte 30 %"],
        ],
        s1Disclaimer: "Consultatif · Pas un conseil juridique",
        s2Tag: "02 · SCOPE-TO-SÉQUESTRE",
        s2Title: "D'un simple brief à vos jalons structurés.",
        s2BriefLbl: "BRIEF CLIENT COLLÉ",
        s2BriefTitle: "Atelier Horizon · 15 000 € HT",
        s2BriefBody: "« Refonte plateforme web & Design System Figma accessible WCAG AA. Acompte de 30 % au démarrage, gabarits responsives et handoff front-end complet. »",
        s2OutLbl: "PROPOSITION DE JALONS GÉNÉRÉE",
        s2Ms: [
          ["J1 · Architecture UX (30 %)", "4 500 €", "Wireframes & flux validés"],
          ["J2 · Design System Figma (40 %)", "6 000 €", "Composants WCAG AA"],
          ["J3 · Handoff & Sources (30 %)", "4 500 €", "Specs & tokens livrés"],
        ],
        s2Btn: "Appliquer au brouillon",
        s2BtnDone: "Jalons importés dans le séquestre",
        s3Tag: "03 · RELANCES FACTUELLES",
        s3Title: "Des relances calmes, fondées sur le droit.",
        s3Desc: "Fini les e-mails gênants. Copilot rédige un brouillon gradué (amiable ou ferme) citant les repères légaux exacts.",
        s3DraftTone: "RELANCE AMIABLE · BROUILLON",
        s3To: "À : comptabilite@maison-lumiere.fr",
        s3Subj: "Objet : Rappel de règlement — Jalon 2 (4 800,00 €)",
        s3Body: "Bonjour Marc, la facture du Jalon 2 arrive à échéance. Pour rappel, conformément à l'art. L. 441-10 du Code de commerce, tout retard expose aux pénalités légales (BCE + 10 pts) et à l'indemnité forfaitaire de 40 €.",
        s3Edit: "Modifier",
        s3Send: "Approuver & envoyer",
        s3SendDone: "Approuvé par le freelance",
        s3Gate: "Aucun envoi sans votre accord explicite",
        s4Tag: "FEUILLE DE ROUTE · À VENIR",
        s4Title: "Bientôt : Tango Salaire.",
        s4Sub: "À chaque jalon libéré, répartissez automatiquement vos revenus en un salaire mensuel régulier (exemple illustratif).",
        s4InLbl: "JALON 1 LIBÉRÉ",
        envelopes: [
          ["URSSAF (~22 %)", "792 €", 22, "#F2B880"],
          ["Réserve de lissage", "468 €", 13, "#A8ADC4"],
          ["Épargne / TVA", "340 €", 9.5, "#6B7290"],
          ["Salaire mensuel versé", "2 000 €", 55.5, "#34D399"],
        ],
        outroTitle: "Sécurisé avant. Lissé après.",
        outroSub: "Le système financier des travailleurs indépendants.",
      }
    : {
        docTitle: "Tango Copilot & The Road to Tango Salaire",
        s0Eyebrow: "TANGO COPILOT · HUMAN-GATED AI",
        s0Title: "Before you sign.<br/>And after you get paid.",
        s0Sub: "Spot risky clauses, draft structured milestones, and compose calm reminders — always requiring your approval.",
        s0AiBadge: "EU AI Act · art. 50 · Advisory only",
        s1Tag: "01 · CONTRACT RADAR",
        s1Title: "Flag risky clauses before you sign.",
        s1File: "Horizon_Agency_Contract.pdf",
        s1DocLines: [
          ["Art. 4 — Intellectual property", "Exclusive, irrevocable, unlimited assignment of all rights & source files…"],
          ["Art. 5 — Revisions & sign-off", "Unlimited revisions until complete client satisfaction, at no extra fee…"],
          ["Art. 6 — Payment terms", "Invoices payable 90 days end-of-month. Zero upfront deposit required…"],
        ],
        flags: [
          ["HIGH", "coral", "Unlimited IP assignment", "CPI art. L. 131-3", "Redline: bound duration, territory & usage"],
          ["MEDIUM", "peach", "Unlimited revisions", "C. com. art. L. 442-1", "Redline: cap at 2 review rounds per milestone"],
          ["HIGH", "coral", "90-day net payment term", "C. com. art. L. 441-10", "Redline: 60-day legal cap + 30% acompte"],
        ],
        s1Disclaimer: "Advisory triage only · Not formal legal advice",
        s2Tag: "02 · SCOPE-TO-SÉQUESTRE",
        s2Title: "Turn any project brief into milestones.",
        s2BriefLbl: "PASTED CLIENT BRIEF",
        s2BriefTitle: "Atelier Horizon · €15,000 excl. VAT",
        s2BriefBody: "“Web platform redesign & WCAG AA accessible Figma Design System. 30% upfront acompte, responsive templates, and full front-end handover.”",
        s2OutLbl: "GENERATED MILESTONE DRAFT",
        s2Ms: [
          ["M1 · UX Architecture (30%)", "€4,500", "Wireframes & flows signed off"],
          ["M2 · Figma Design System (40%)", "€6,000", "WCAG AA component library"],
          ["M3 · Handover & Sources (30%)", "€4,500", "Specs & tokens delivered"],
        ],
        s2Btn: "Apply to draft",
        s2BtnDone: "Milestones imported to draft",
        s3Tag: "03 · FACTUAL REMINDERS",
        s3Title: "Calm reminders, backed by French law.",
        s3Desc: "Skip awkward chasing. Copilot drafts tiered reminders citing exact statutory anchors — under your full control.",
        s3DraftTone: "FRIENDLY REMINDER · DRAFT",
        s3To: "To: accounts@maison-lumiere.fr",
        s3Subj: "Subject: Payment reminder — Milestone 2 (€4,800.00)",
        s3Body: "Hi Marc, Milestone 2's invoice is now due. As a reminder under French Commercial Code art. L. 441-10, late payments trigger statutory interest (ECB + 10 pts) and a €40 fixed recovery indemnity.",
        s3Edit: "Edit draft",
        s3Send: "Approve & send",
        s3SendDone: "Approved by freelancer",
        s3Gate: "Never sent without explicit approval",
        s4Tag: "UPCOMING ROADMAP",
        s4Title: "Next up: Tango Salaire.",
        s4Sub: "On every released milestone, automatically split income into reserves and a steady monthly salary (illustrative example).",
        s4InLbl: "MILESTONE 1 RELEASED",
        envelopes: [
          ["URSSAF (~22%)", "€792", 22, "#F2B880"],
          ["Smoothing buffer", "€468", 13, "#A8ADC4"],
          ["Savings / VAT", "€340", 9.5, "#6B7290"],
          ["Monthly salary payout", "€2,000", 55.5, "#34D399"],
        ],
        outroTitle: "Secured before. Smoothed after.",
        outroSub: "The financial operating system for independent workers.",
      };

  const extraCss = /* css */ `
    #p0 { z-index: 10; }
    .p0-wrap {
      height: 100%;
      padding: 72px 84px;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 24px;
    }
    .p0-title { font-size: 80px; line-height: 1.03; color: var(--ivory); }
    .p0-sub { font-size: 21px; color: var(--mist); max-width: 760px; line-height: 1.48; }

    #p1 { z-index: 11; }
    .p-stage {
      position: absolute;
      top: 96px;
      left: 48px;
      right: 48px;
      bottom: 42px;
      display: flex;
      flex-direction: column;
      gap: 22px;
    }
    .radar-grid {
      flex: 1;
      display: grid;
      grid-template-columns: 0.96fr 1.08fr;
      gap: 28px;
      align-items: stretch;
    }
    .doc-sheet {
      position: relative;
      background: #FFFFFF;
      border: 1px solid rgba(31, 36, 64, 0.2);
      border-radius: 6px;
      padding: 24px 26px;
      display: flex;
      flex-direction: column;
      gap: 16px;
      box-shadow: 0 24px 50px -20px rgba(31, 36, 64, 0.18);
      overflow: hidden;
    }
    .doc-clause {
      padding: 15px 16px;
      border-radius: 4px;
      border: 1px solid rgba(31, 36, 64, 0.1);
      background: var(--alabaster);
    }
    .scan-beam {
      position: absolute;
      left: 0;
      right: 0;
      height: 4px;
      background: linear-gradient(90deg, transparent, var(--coral), transparent);
      box-shadow: 0 0 22px 6px rgba(232, 93, 61, 0.35);
      top: 0;
      pointer-events: none;
    }
    .flag-card {
      padding: 18px 20px;
      border-radius: 5px;
      background: var(--navy);
      color: var(--ivory);
      border: 1px solid rgba(168, 173, 196, 0.26);
      display: flex;
      flex-direction: column;
      gap: 8px;
      opacity: 0;
    }

    #p2 { z-index: 12; }
    .s2s-grid {
      flex: 1;
      display: grid;
      grid-template-columns: 0.9fr 86px 1.15fr;
      align-items: center;
    }
    .brief-card {
      background: #FFFFFF;
      border: 1px solid rgba(31, 36, 64, 0.2);
      border-radius: 6px;
      padding: 28px;
      display: flex;
      flex-direction: column;
      gap: 16px;
      box-shadow: 0 22px 48px -18px rgba(31, 36, 64, 0.16);
    }
    .spark-orb {
      width: 54px;
      height: 54px;
      border-radius: 50%;
      background: var(--coral);
      color: var(--ivory);
      display: flex;
      align-items: center;
      justify-content: center;
      margin: 0 auto;
      box-shadow: 0 12px 28px rgba(232, 93, 61, 0.42);
    }

    #p3 { z-index: 13; }
    .split-layout {
      position: absolute;
      top: 106px;
      left: 48px;
      right: 48px;
      bottom: 48px;
      display: grid;
      grid-template-columns: 380px 1fr;
      gap: 44px;
      align-items: center;
    }
    .email-card {
      background: #FFFFFF;
      border: 1px solid rgba(31, 36, 64, 0.2);
      border-radius: 6px;
      overflow: hidden;
      box-shadow: 0 26px 56px -18px rgba(31, 36, 64, 0.2);
    }

    #p4 { z-index: 14; }
    .sal-grid {
      flex: 1;
      display: grid;
      grid-template-columns: 320px 64px 1fr;
      gap: 0;
      align-items: center;
    }
    .sal-in {
      padding: 34px 30px;
      background: rgba(250, 246, 240, 0.06);
      border: 1px solid rgba(242, 184, 128, 0.42);
      border-radius: 6px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .env-row {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 16px 20px;
      background: rgba(250, 246, 240, 0.05);
      border: 1px solid rgba(168, 173, 196, 0.22);
      border-radius: 5px;
    }
    .env-track {
      height: 12px;
      border-radius: 3px;
      background: rgba(250, 246, 240, 0.1);
      overflow: hidden;
    }
    .env-bar {
      height: 100%;
      border-radius: 3px;
      transform-origin: left center;
      transform: scaleX(0);
    }

    #p5 { z-index: 15; }
    .outro-wrap {
      height: 100%;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      gap: 22px;
    }
  `;

  const bodyHtml = `
    <!-- SCENE 0: INTRO (0.0 - 3.65s) -->
    <section id="p0" class="scene bg-navy bg-grid-dark">
      <div class="p0-wrap">
        <div id="p0-logo">${tangoLoopSvg({ idPrefix: "cp0", width: 88, height: 60, variant: "dark" })}</div>
        <span id="p0-eye" class="eyebrow" style="color: var(--peach);">
          <span class="eyebrow-dot"></span>${copy.s0Eyebrow}
        </span>
        <h1 id="p0-title" class="editorial p0-title">${copy.s0Title}</h1>
        <p id="p0-sub" class="p0-sub">${copy.s0Sub}</p>
        <span id="p0-badge" class="pill pill-emerald-dark" style="align-self:flex-start; font-size:13.5px; padding:9px 16px;">${SHIELD_SVG} ${copy.s0AiBadge}</span>
      </div>
    </section>

    <!-- SCENE 1: CONTRACT RADAR (3.3 - 10.65s) -->
    <section id="p1" class="scene bg-ivory bg-grid-light">
      <div class="scene-chrome">
        <div class="brand-mini" style="color: var(--navy);">
          ${tangoLoopSvg({ idPrefix: "cp1", width: 38, height: 26, variant: "light" })}
          <span>Tango Copilot</span>
        </div>
        <span class="pill pill-coral">${copy.s1Tag}</span>
      </div>

      <div class="p-stage">
        <div id="p1-head" style="display:flex; justify-content:space-between; align-items:flex-end; gap:20px;">
          <h2 class="editorial" style="font-size: 40px; color: var(--navy); white-space: nowrap;">${copy.s1Title}</h2>
          <span class="pill pill-ivory" style="font-size: 12px; flex-shrink: 0;">${copy.s1Disclaimer}</span>
        </div>

        <div class="radar-grid">
          <div id="p1-doc" class="doc-sheet">
            <div style="display:flex; align-items:center; justify-content:space-between; border-bottom:1px solid rgba(31,36,64,0.12); padding-bottom:14px;">
              <span class="mono" style="font-size:14px; font-weight:700; display:inline-flex; align-items:center; gap:9px;">
                ${FILE_SVG} ${copy.s1File}
              </span>
              <span id="p1-scan-pill" class="pill pill-coral" style="font-size:11px; padding:4px 10px;">SCANNING…</span>
            </div>
            <div style="display:flex; flex-direction:column; gap:16px; flex:1; justify-content:center;">
              ${copy.s1DocLines
                .map(
                  ([hdr, body], i) => `
                <div id="dc-${i}" class="doc-clause">
                  <div class="mono" style="font-size:12.5px; font-weight:700; color:var(--navy);">${hdr}</div>
                  <div style="font-size:15px; color:rgba(31,36,64,0.78); margin-top:6px; line-height:1.45;">${body}</div>
                </div>`
                )
                .join("")}
            </div>
            <div id="scan-beam" class="scan-beam"></div>
          </div>

          <div style="display:flex; flex-direction:column; gap:16px; justify-content:center;">
            ${copy.flags
              .map(
                ([sev, tone, title, cite, redline], i) => `
              <div id="fl-${i}" class="flag-card">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:10px;">
                  <span class="pill ${tone === "coral" ? "pill-coral-dark" : "pill-peach-dark"}" style="font-size:11px; padding:3px 9px;">${sev}</span>
                  <span class="mono" style="font-size:12px; color:var(--peach);">${cite}</span>
                </div>
                <div class="editorial" style="font-size: 27px; color: var(--ivory);">${title}</div>
                <div style="font-size: 14px; color: #6EE7B7;">→ ${redline}</div>
              </div>`
              )
              .join("")}
          </div>
        </div>
      </div>
    </section>

    <!-- SCENE 2: SCOPE-TO-SÉQUESTRE (10.3 - 15.65s) -->
    <section id="p2" class="scene bg-ivory bg-grid-light">
      <div class="scene-chrome">
        <div class="brand-mini" style="color: var(--navy);">
          ${tangoLoopSvg({ idPrefix: "cp2", width: 38, height: 26, variant: "light" })}
          <span>Tango Copilot</span>
        </div>
        <span class="pill pill-coral">${copy.s2Tag}</span>
      </div>

      <div class="p-stage">
        <h2 id="p2-head" class="editorial" style="font-size: 46px; color: var(--navy);">${copy.s2Title}</h2>
        <div class="s2s-grid">
          <div id="p2-brief" class="brief-card">
            <span class="mono" style="font-size:12px; color:var(--slate); letter-spacing:0.08em;">${copy.s2BriefLbl}</span>
            <div class="editorial" style="font-size: 30px; color: var(--navy);">${copy.s2BriefTitle}</div>
            <p style="font-size: 16.5px; color: rgba(31,36,64,0.82); line-height: 1.55; font-style: italic;">${copy.s2BriefBody}</p>
          </div>

          <div id="p2-orb" class="spark-orb" style="opacity:0;">${SPARK_SVG}</div>

          <div id="p2-out" class="app-window-dark" style="opacity:0;">
            <div class="win-bar win-bar-dark">
              <span class="mono" style="font-size:12px; color:var(--peach); font-weight:700; letter-spacing:0.08em;">${copy.s2OutLbl}</span>
              <span class="pill pill-peach-dark" style="font-size:11px; padding:3px 9px;">30 / 40 / 30</span>
            </div>
            <div style="padding:22px 24px; display:flex; flex-direction:column; gap:12px;">
              ${copy.s2Ms
                .map(
                  ([lbl, amt, crit], i) => `
                <div id="p2m-${i}" style="padding:14px 16px; background:rgba(250,246,240,0.06); border:1px solid rgba(168,173,196,0.24); border-radius:4px; display:flex; justify-content:space-between; align-items:center; gap:12px;">
                  <div>
                    <div style="font-size:15.5px; font-weight:600; color:var(--ivory);">${lbl}</div>
                    <div class="mono" style="font-size:12px; color:var(--mist); margin-top:3px;">✓ ${crit}</div>
                  </div>
                  <span class="mono" style="font-size:20px; font-weight:700; color:var(--peach); white-space:nowrap;">${amt}</span>
                </div>`
                )
                .join("")}
              <div style="display:flex; justify-content:flex-end; padding-top:6px;">
                <div id="p2-btn" class="btn btn-coral">${copy.s2Btn}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- SCENE 3: HUMAN-GATED RELANCES (15.3 - 19.95s) -->
    <section id="p3" class="scene bg-ivory bg-grid-light">
      <div class="scene-chrome">
        <div class="brand-mini" style="color: var(--navy);">
          ${tangoLoopSvg({ idPrefix: "cp3", width: 38, height: 26, variant: "light" })}
          <span>Tango Copilot</span>
        </div>
        <span class="pill pill-coral">${copy.s3Tag}</span>
      </div>

      <div class="split-layout">
        <div style="display:flex; flex-direction:column; gap:18px;">
          <h2 id="p3-title" class="editorial" style="font-size: 48px; line-height: 1.06; color: var(--navy);">${copy.s3Title}</h2>
          <p id="p3-desc" style="font-size: 17px; line-height: 1.55; color: rgba(31,36,64,0.8);">${copy.s3Desc}</p>
          <span id="p3-gate" class="pill pill-emerald" style="align-self:flex-start; font-size:12px; white-space:normal; line-height:1.4; max-width:100%; padding:8px 12px;">${SHIELD_SVG} <span>${copy.s3Gate}</span></span>
        </div>

        <div id="p3-card" class="email-card">
          <div class="win-bar">
            <span class="pill pill-peach" style="font-size:11px; padding:3px 9px;">${copy.s3DraftTone}</span>
            <span class="mono" style="font-size:12px; color:var(--slate);">C. com. L. 441-10</span>
          </div>
          <div style="padding: 26px 28px; display:flex; flex-direction:column; gap:16px;">
            <div style="border-bottom:1px solid rgba(31,36,64,0.12); padding-bottom:12px; display:flex; flex-direction:column; gap:4px;">
              <div class="mono" style="font-size:13px; color:var(--slate);">${copy.s3To}</div>
              <div style="font-size:16.5px; font-weight:700; color:var(--navy);">${copy.s3Subj}</div>
            </div>
            <p style="font-size: 16px; line-height: 1.62; color: rgba(31,36,64,0.88);">${copy.s3Body}</p>
            <div style="display:flex; gap:10px;">
              <span class="pill pill-ivory">${isFr ? "40 €" : "€40"} · D. 441-5</span>
              <span class="pill pill-ivory">${isFr ? "BCE + 10 pts" : "ECB + 10 pts"}</span>
            </div>
            <div style="display:flex; justify-content:flex-end; gap:12px; padding-top:8px;">
              <div class="btn" style="background:var(--alabaster); border:1px solid rgba(31,36,64,0.22); color:var(--navy);">${copy.s3Edit}</div>
              <div id="p3-btn" class="btn btn-navy">${copy.s3Send}</div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- SCENE 4: UPCOMING ROADMAP — TANGO SALAIRE (19.6 - 23.95s) -->
    <section id="p4" class="scene bg-navy bg-grid-dark">
      <div class="scene-chrome">
        <div class="brand-mini" style="color: var(--ivory);">
          ${tangoLoopSvg({ idPrefix: "cp4", width: 38, height: 26, variant: "dark" })}
          <span>Tango Salaire</span>
        </div>
        <span class="pill pill-peach-dark">${copy.s4Tag}</span>
      </div>

      <div class="p-stage">
        <div id="p4-head">
          <h2 class="editorial" style="font-size: 48px; color: var(--ivory);">${copy.s4Title}</h2>
          <p style="font-size: 17px; color: var(--mist); margin-top: 6px; max-width: 820px;">${copy.s4Sub}</p>
        </div>

        <div class="sal-grid">
          <div id="p4-in" class="sal-in">
            <span class="mono" style="font-size:12px; color:var(--peach); letter-spacing:0.1em;">${copy.s4InLbl}</span>
            <div class="mono" style="font-size:48px; font-weight:700; color:var(--ivory);">${isFr ? "3\u202f600\u00a0€" : "€3,600"}</div>
            <span class="pill pill-emerald-dark" style="align-self:flex-start; margin-top:6px;">${CHECK_SVG} Maison Lumière · ${isFr ? "J1" : "M1"}</span>
          </div>

          <div id="p4-arrow" style="display:flex; justify-content:center; align-items:center;">
            <span class="mono" style="font-size:34px; font-weight:700; color:var(--peach);">→</span>
          </div>

          <div style="display:flex; flex-direction:column; gap:14px;">
            ${copy.envelopes
              .map(
                ([lbl, amt, pct, color], i) => `
              <div id="env-${i}" class="env-row" style="${i === 3 ? "border-color: rgba(52,211,153,0.52); background: rgba(6,78,59,0.34);" : ""}">
                <div style="display:flex; justify-content:space-between; align-items:center;">
                  <span style="font-size:16px; font-weight:600; color:${i === 3 ? "#6EE7B7" : "var(--ivory)"};">${lbl}</span>
                  <span class="mono" style="font-size:20px; font-weight:700; color:${i === 3 ? "#6EE7B7" : color};">${amt}</span>
                </div>
                <div class="env-track">
                  <div id="eb-${i}" class="env-bar" style="width:${pct}%; background:${color};"></div>
                </div>
              </div>`
              )
              .join("")}
          </div>
        </div>
      </div>
    </section>

    <!-- SCENE 5: OUTRO (23.6 - 26.0s) -->
    <section id="p5" class="scene bg-navy bg-grid-dark">
      <div class="outro-wrap">
        <div id="p5-logo">${tangoLoopSvg({ idPrefix: "cp5", width: 126, height: 86, variant: "dark" })}</div>
        <h2 id="p5-title" class="editorial" style="font-size: 68px; color: var(--ivory);">${copy.outroTitle}</h2>
        <div id="p5-sub" style="font-size: 20px; color: var(--mist);">${copy.outroSub}</div>
        <span id="p5-cta" class="pill pill-coral-dark" style="font-size:15px; padding:10px 22px; letter-spacing:0.08em;">usetango.fr</span>
      </div>
    </section>
  `;

  const renderScript = /* js */ `
    const COPY = ${JSON.stringify({
      s2Btn: copy.s2Btn,
      s2BtnDone: copy.s2BtnDone,
      s3Send: copy.s3Send,
      s3SendDone: copy.s3SendDone,
      scanned: isFr ? "3 CLAUSES SIGNALÉES" : "3 CLAUSES FLAGGED",
      scanning: isFr ? "ANALYSE EN COURS…" : "SCANNING…",
    })};

    window.__setTime = function(t) {
      hideCursor();

      // Scene 0: 0 -> 3.65
      const t0 = setScene('p0', t, 0, 3.65, 0, 0.35);
      if (t0 >= 0) {
        animateLogo('cp0', t0, 0.08, 1.0);
        reveal('p0-eye', t0, 0.16, 0.45, 12);
        reveal('p0-title', t0, 0.3, 0.65, 24);
        reveal('p0-sub', t0, 0.6, 0.58, 16);
        reveal('p0-badge', t0, 0.9, 0.5, 12);
      }

      // Scene 1: Contract Radar (3.3 -> 10.65)
      const t1 = setScene('p1', t, 3.3, 10.65, 0.38, 0.36);
      if (t1 >= 0) {
        reveal('p1-head', t1, 0.08, 0.5, 14);
        reveal('p1-doc', t1, 0.18, 0.6, 0, -22);

        // Scan beam sweeps 0.9 -> 4.9 (global 4.2 -> 8.2s)
        const scanP = prog(t1, 0.9, 4.9);
        const beam = $('scan-beam');
        beam.style.top = lerp(56, 445, easeInOut(scanP)).toFixed(1) + 'px';
        beam.style.opacity = (scanP > 0 && scanP < 1 ? 1 : 0).toFixed(2);

        // Flag times align with audio clicks: 5.2, 6.5, 7.8s => local 1.9, 3.2, 4.5s
        const flagTimes = [1.9, 3.2, 4.5];
        const flagColors = ['rgba(232,93,61,0.14)', 'rgba(242,184,128,0.28)', 'rgba(232,93,61,0.14)'];
        const flagBorders = ['rgba(232,93,61,0.55)', 'rgba(232,93,61,0.42)', 'rgba(232,93,61,0.55)'];
        flagTimes.forEach((ft, idx) => {
          const hit = t1 >= ft;
          const dc = $('dc-' + idx);
          dc.style.background = hit ? flagColors[idx] : '#FAF8F5';
          dc.style.borderColor = hit ? flagBorders[idx] : 'rgba(31,36,64,0.1)';
          if (hit) {
            reveal('fl-' + idx, t1, ft, 0.52, 14, 18);
          } else {
            $('fl-' + idx).style.opacity = '0';
          }
        });

        const sp = $('p1-scan-pill');
        sp.textContent = t1 >= 4.7 ? COPY.scanned : COPY.scanning;
      }

      // Scene 2: Scope-to-Séquestre (10.3 -> 15.65)
      const t2 = setScene('p2', t, 10.3, 15.65, 0.38, 0.36);
      if (t2 >= 0) {
        reveal('p2-head', t2, 0.08, 0.5, 14);
        reveal('p2-brief', t2, 0.18, 0.58, 0, -20);
        // Spark at global 12.3s => local 2.0s
        if (t2 >= 1.4) pop('p2-orb', t2, 1.4, 0.45);
        else $('p2-orb').style.opacity = '0';

        if (t2 >= 1.9) {
          reveal('p2-out', t2, 1.9, 0.55, 0, 22);
          reveal('p2m-0', t2, 2.1, 0.42, 10);
          reveal('p2m-1', t2, 2.32, 0.42, 10);
          reveal('p2m-2', t2, 2.54, 0.42, 10);
        } else {
          $('p2-out').style.opacity = '0';
        }

        const clickAt = 3.7; // global 14.0s
        const btn = $('p2-btn');
        const clicked = t2 >= clickAt;
        btn.className = clicked ? 'btn btn-emerald' : 'btn btn-coral';
        btn.textContent = clicked ? '✓ ' + COPY.s2BtnDone : COPY.s2Btn;
        btn.style.transform = (t2 >= clickAt - 0.06 && t2 < clickAt + 0.12) ? 'scale(0.96)' : 'scale(1)';

        if (t2 >= 2.75 && t2 <= 4.9) {
          const r = btn.getBoundingClientRect();
          const tx = r.left + r.width * 0.5;
          const ty = r.top + r.height * 0.52;
          const m = easeInOut(prog(t2, 2.8, clickAt - 0.1));
          const cx = lerp(tx + 90, tx, m);
          const cy = lerp(ty + 70, ty, m);
          const cop = Math.min(prog(t2, 2.75, 3.0), 1 - prog(t2, 4.45, 4.85));
          const cs = (t2 >= clickAt - 0.06 && t2 <= clickAt + 0.12) ? 0.86 : 1;
          setCursor(cx, cy, cop, cs);
          setRipple(tx, ty, t2, clickAt, '#34D399');
        }
      }

      // Scene 3: Human-Gated Relances (15.3 -> 19.95)
      const t3 = setScene('p3', t, 15.3, 19.95, 0.38, 0.36);
      if (t3 >= 0) {
        reveal('p3-title', t3, 0.08, 0.52, 18);
        reveal('p3-desc', t3, 0.25, 0.52, 14);
        reveal('p3-gate', t3, 0.42, 0.48, 12);
        reveal('p3-card', t3, 0.16, 0.6, 20, 0, 0.98);

        const clickAt = 2.5; // global 17.8s
        const btn = $('p3-btn');
        const clicked = t3 >= clickAt;
        btn.className = clicked ? 'btn btn-emerald' : 'btn btn-navy';
        btn.textContent = clicked ? '✓ ' + COPY.s3SendDone : COPY.s3Send;
        btn.style.transform = (t3 >= clickAt - 0.06 && t3 < clickAt + 0.12) ? 'scale(0.96)' : 'scale(1)';

        if (t3 >= 1.4 && t3 <= 3.9) {
          const r = btn.getBoundingClientRect();
          const tx = r.left + r.width * 0.5;
          const ty = r.top + r.height * 0.52;
          const m = easeInOut(prog(t3, 1.5, clickAt - 0.1));
          const cx = lerp(tx + 100, tx, m);
          const cy = lerp(ty + 80, ty, m);
          const cop = Math.min(prog(t3, 1.4, 1.7), 1 - prog(t3, 3.45, 3.85));
          const cs = (t3 >= clickAt - 0.06 && t3 <= clickAt + 0.12) ? 0.86 : 1;
          setCursor(cx, cy, cop, cs);
          setRipple(tx, ty, t3, clickAt, '#059669');
        }
      }

      // Scene 4: Upcoming Roadmap — Tango Salaire (19.6 -> 23.95)
      const t4 = setScene('p4', t, 19.6, 23.95, 0.38, 0.38);
      if (t4 >= 0) {
        reveal('p4-head', t4, 0.08, 0.5, 14);
        reveal('p4-in', t4, 0.2, 0.56, 0, -20);
        [0, 1, 2, 3].forEach((i) => {
          reveal('env-' + i, t4, 0.45 + i * 0.22, 0.46, 14);
          $('eb-' + i).style.transform = 'scaleX(' + easeExpo(prog(t4, 0.72 + i * 0.24, 1.55 + i * 0.24)).toFixed(4) + ')';
        });
      }

      // Scene 5: Outro (23.6 -> 26.0)
      const t5 = setScene('p5', t, 23.6, 26.1, 0.4, 0);
      if (t5 >= 0) {
        animateLogo('cp5', t5, 0.08, 0.85);
        reveal('p5-title', t5, 0.28, 0.58, 18);
        reveal('p5-sub', t5, 0.52, 0.5, 14);
        pop('p5-cta', t5, 0.76, 0.44);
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
