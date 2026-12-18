// Video 2: Guest Client Experience, v1→v2 Versioning, Human-Only Disputes & Declining Fees (26.0s, FR & EN)
import {
  CHECK_SVG,
  LOCK_SVG,
  SCALE_SVG,
  SHIELD_SVG,
  tangoLoopSvg,
  wrapDocument,
} from "./shared-styles.mjs";

export function buildClientHtml(locale = "fr") {
  const isFr = locale === "fr";

  const copy = isFr
    ? {
        docTitle: "Tango — Expérience client & protection bilatérale",
        s0Eyebrow: "EXPÉRIENCE CLIENT · /S/[TOKEN]",
        s0Title: "Vos clients disent oui.<br/>Sans créer de compte.",
        s0Sub: "Une garantie de bonne fin — jamais un signal de méfiance.",
        s0Pills: ["0 mot de passe", "< 2 minutes", "Garantie de remboursement"],
        s1Tag: "01 · PORTAIL INVITÉ",
        s1Title: "Un lien sécurisé. Validation en 2 minutes.",
        s1Desc: "Aucun compte ni mot de passe. Votre client ou sa direction achats choisit sa langue, vérifie le périmètre et accepte en un clic.",
        s1NoPass: "Jeton haché · Sans inscription",
        s1ProtTitle: "Comment votre acompte est protégé",
        s1ProtBody: "Les 3 600,00 € restent cantonnés sur le Jalon 1 via un PSP agréé UE. Ils ne sont libérés qu'après votre validation.",
        s1Signer: "Marc Lefèvre · Maison Lumière SAS",
        s1Check: "J'accepte le périmètre version v1 (sha256:8f4d9c…)",
        s1Btn: "Accepter l'accord v1",
        s1BtnDone: "Accord v1 accepté · Horodaté",
        s2Tag: "02 · VERSIONNEMENT IMMUABLE",
        s2Title: "Le périmètre évolue ? La v2 protège les deux parties.",
        s2V1Badge: "ARCHIVÉE · IMMUABLE",
        s2V1Title: "Version v1",
        s2V1Sub: "3 jalons · 30 / 40 / 30",
        s2V1Note: "Acceptée par Marc Lefèvre",
        s2V2Badge: "RÉ-ACCEPTATION REQUISE",
        s2V2Title: "Version v2",
        s2V2Sub: "3 jalons + Landing page mobile",
        s2V2Delta: "+ 2 400,00 € ajoutés au périmètre",
        s2V2Note: "En attente d'accord client",
        s2Foot: "Fini les avenants perdus dans des fils d'e-mails.",
        s3Tag: "03 · MÉDIATION HUMAINE",
        s3Title: "Trois choix clairs. Un filet de sécurité humain.",
        s3C1Title: "Approuver",
        s3C1Body: "Libération immédiate du jalon et piste d'audit comptable.",
        s3C2Title: "Réviser",
        s3C2Body: "Demande d'ajustement ciblée sur les critères binaires.",
        s3C3Title: "Ouvrir un litige",
        s3C3Body: "Gèle instantanément le jalon et ouvre un dossier /ops.",
        s3FreezeBadge: "JALON GELÉ · 3 600,00 €",
        s3FreezeTitle: "Arbitrage 100 % humain — équipe Opérations (/ops)",
        s3FreezeSub: "5 issues documentées (libération, remboursement partiel ou total).",
        s3NoAi: "Jamais tranché par une IA",
        s4Tag: "04 · TARIFS DÉGRESSIFS",
        s4Title: "La confiance prouvée fait baisser vos frais.",
        tiers: [
          ["Découverte", "0 €", "Tout accord ≤ 1 000 €"],
          ["New", "4,9 %", "1re mission · min 9 €"],
          ["Proven", "2,9 %", "Dès 1 projet clos sans litige"],
          ["Trusted", "1,9 %", "Récurrent · plafond 990 €"],
        ],
        s4Split: "Répartition libre : 100 % Freelance  ·  50 / 50  ·  100 % Client",
      }
    : {
        docTitle: "Tango — Client Experience & Bilateral Protection",
        s0Eyebrow: "CLIENT EXPERIENCE · /S/[TOKEN]",
        s0Title: "Built so clients say yes.<br/>Zero signup required.",
        s0Sub: "A structured delivery guarantee — never a sign of distrust.",
        s0Pills: ["No password", "Under 2 minutes", "Structured refund path"],
        s1Tag: "01 · GUEST PORTAL",
        s1Title: "One secure link. Accepted in 2 minutes.",
        s1Desc: "No account creation or passwords. Your buyer or finance team switches language, checks the scope, and accepts in one click.",
        s1NoPass: "Hashed token · No signup",
        s1ProtTitle: "How your deposit is protected",
        s1ProtBody: "Your €3,600.00 stays ring-fenced on Milestone 1 via an EU-licensed PSP. Funds release only when you approve deliverables.",
        s1Signer: "Marc Lefèvre · Maison Lumière SAS",
        s1Check: "I explicitly accept version v1 scope (sha256:8f4d9c…)",
        s1Btn: "Accept agreement v1",
        s1BtnDone: "Agreement v1 accepted · Timestamped",
        s2Tag: "02 · IMMUTABLE VERSIONING",
        s2Title: "Scope changed? Version v2 protects both sides.",
        s2V1Badge: "ARCHIVED · IMMUTABLE",
        s2V1Title: "Version v1",
        s2V1Sub: "3 milestones · 30 / 40 / 30",
        s2V1Note: "Accepted by Marc Lefèvre",
        s2V2Badge: "FRESH CONSENT REQUIRED",
        s2V2Title: "Version v2",
        s2V2Sub: "3 milestones + Mobile landing page",
        s2V2Delta: "+ €2,400.00 added to scope",
        s2V2Note: "Awaiting explicit client consent",
        s2Foot: "No more scope drift buried in endless email threads.",
        s3Tag: "03 · HUMAN MEDIATION",
        s3Title: "Three clear choices. A human safety net.",
        s3C1Title: "Approve",
        s3C1Body: "Immediate milestone release with Finance audit trail.",
        s3C2Title: "Request changes",
        s3C2Body: "Constructive revision tied to agreed binary criteria.",
        s3C3Title: "Open a dispute",
        s3C3Body: "Instantly freezes the milestone for Operations review.",
        s3FreezeBadge: "MILESTONE FROZEN · €3,600.00",
        s3FreezeTitle: "100% human arbitration — Operations team (/ops)",
        s3FreezeSub: "5 documented outcomes (release, partial or full refund).",
        s3NoAi: "Never auto-decided by AI",
        s4Tag: "04 · TRUST-PRICED TIERS",
        s4Title: "Proven trust lowers your fees automatically.",
        tiers: [
          ["Discovery", "€0", "Any agreement ≤ €1,000"],
          ["New", "4.9%", "1st mission · min €9"],
          ["Proven", "2.9%", "After 1 clean completion"],
          ["Trusted", "1.9%", "Repeat client · €990 cap"],
        ],
        s4Split: "Flexible fee split: 100% Freelancer  ·  50 / 50  ·  100% Client",
      };

  const extraCss = /* css */ `
    #c0 { z-index: 10; }
    .c0-wrap {
      height: 100%;
      padding: 72px 84px;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 24px;
      position: relative;
    }
    .c0-accent {
      position: absolute;
      left: 0;
      top: 0;
      bottom: 0;
      width: 10px;
      background: var(--coral);
    }
    .c0-title {
      font-size: 80px;
      line-height: 1.03;
      color: var(--navy);
      max-width: 960px;
    }
    .c0-sub {
      font-size: 23px;
      color: rgba(31, 36, 64, 0.78);
      max-width: 720px;
    }

    #c1 { z-index: 11; }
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
    .side-title { font-size: 48px; line-height: 1.06; color: var(--navy); }
    .side-desc { font-size: 17px; line-height: 1.55; color: rgba(31, 36, 64, 0.8); }
    .lang-toggle {
      display: inline-flex;
      border: 1px solid rgba(31, 36, 64, 0.2);
      border-radius: 3px;
      overflow: hidden;
      font-size: 11px;
      font-weight: 700;
    }
    .lang-toggle span { padding: 4px 8px; color: var(--slate); background: #fff; }
    .lang-toggle span.on { background: var(--navy); color: var(--ivory); }
    .prot-box {
      background: #1F2440;
      color: var(--ivory);
      padding: 20px 22px;
      border-radius: 5px;
      display: flex;
      gap: 16px;
      align-items: flex-start;
    }
    .prot-icon {
      width: 40px;
      height: 40px;
      border-radius: 4px;
      background: rgba(242, 184, 128, 0.16);
      color: var(--peach);
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .consent-row {
      display: flex;
      align-items: center;
      gap: 14px;
      padding: 15px 18px;
      border: 1px solid rgba(31, 36, 64, 0.2);
      border-radius: 4px;
      background: var(--alabaster);
      font-size: 15px;
      font-weight: 500;
    }
    .cbox {
      width: 24px;
      height: 24px;
      border-radius: 4px;
      border: 2px solid rgba(31, 36, 64, 0.35);
      background: #fff;
      display: flex;
      align-items: center;
      justify-content: center;
      color: #fff;
      flex-shrink: 0;
    }
    .cbox.checked { background: var(--emerald); border-color: var(--emerald); }

    #c2 { z-index: 12; }
    .v-stage {
      position: absolute;
      top: 100px;
      left: 56px;
      right: 56px;
      bottom: 48px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .v-grid {
      display: grid;
      grid-template-columns: 1fr 90px 1.08fr;
      align-items: center;
      gap: 0;
      margin: 10px 0;
    }
    .v-card {
      padding: 32px 34px;
      border-radius: 6px;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .v-card-old {
      background: rgba(255, 255, 255, 0.72);
      border: 1px solid rgba(31, 36, 64, 0.2);
    }
    .v-card-new {
      background: var(--navy);
      color: var(--ivory);
      border: 2px solid var(--coral);
      box-shadow: 0 28px 60px -18px rgba(31, 36, 64, 0.34);
    }

    #c3 { z-index: 13; }
    .choices-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 22px;
    }
    .ch-card {
      padding: 24px 26px;
      border-radius: 6px;
      background: rgba(250, 246, 240, 0.05);
      border: 1px solid rgba(168, 173, 196, 0.24);
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .freeze-banner {
      padding: 26px 32px;
      border-radius: 6px;
      background: rgba(232, 93, 61, 0.14);
      border: 1px solid rgba(232, 93, 61, 0.52);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 28px;
      opacity: 0;
    }

    #c4 { z-index: 14; }
    .tiers-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 20px;
      align-items: stretch;
    }
    .tier-card {
      padding: 28px 24px;
      border-radius: 6px;
      background: rgba(250, 246, 240, 0.06);
      border: 1px solid rgba(168, 173, 196, 0.26);
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 18px;
      min-height: 225px;
    }
    .tier-card.hi {
      background: var(--ivory);
      color: var(--navy);
      border-color: var(--peach);
    }
    .tier-rate {
      font-size: 48px;
      font-weight: 700;
      line-height: 1;
    }
  `;

  const bodyHtml = `
    <!-- SCENE 0: INTRO (0.0 - 3.6s) -->
    <section id="c0" class="scene bg-ivory bg-grid-light">
      <div class="c0-accent"></div>
      <div class="c0-wrap">
        <div id="c0-logo" style="margin-bottom: 6px;">${tangoLoopSvg({ idPrefix: "cl0", width: 84, height: 58, variant: "light" })}</div>
        <span id="c0-eye" class="eyebrow" style="color: var(--coral);">
          <span class="eyebrow-dot"></span>${copy.s0Eyebrow}
        </span>
        <h1 id="c0-title" class="editorial c0-title">${copy.s0Title}</h1>
        <p id="c0-sub" class="c0-sub">${copy.s0Sub}</p>
        <div id="c0-pills" style="display:flex; gap:12px; margin-top: 8px;">
          ${copy.s0Pills.map((p) => `<span class="pill pill-ivory" style="font-size:13.5px; padding:8px 14px;">✓ ${p}</span>`).join("")}
        </div>
      </div>
    </section>

    <!-- SCENE 1: GUEST PORTAL (3.3 - 10.2s) -->
    <section id="c1" class="scene bg-ivory bg-grid-light">
      <div class="scene-chrome">
        <div class="brand-mini" style="color: var(--navy);">
          ${tangoLoopSvg({ idPrefix: "cl1", width: 38, height: 26, variant: "light" })}
          <span>Tango</span>
        </div>
        <span class="pill pill-coral">${copy.s1Tag}</span>
      </div>

      <div class="split-layout">
        <div style="display:flex; flex-direction:column; gap:18px;">
          <h2 id="c1-title" class="editorial side-title">${copy.s1Title}</h2>
          <p id="c1-desc" class="side-desc">${copy.s1Desc}</p>
        </div>

        <div id="c1-win" class="app-window">
          <div class="win-bar">
            <div class="win-dots"><i></i><i></i><i></i></div>
            <div class="win-url">${LOCK_SVG} usetango.fr/s/ml-8f4d9c</div>
            <div class="mono lang-toggle">
              <span id="lt-fr" class="${isFr ? "on" : ""}">FR</span>
              <span id="lt-en" class="${isFr ? "" : "on"}">EN</span>
            </div>
          </div>
          <div style="padding: 28px 30px; display:flex; flex-direction:column; gap:20px;">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <div>
                <div class="mono" style="font-size:12px; color:var(--slate);">${copy.s1Signer}</div>
                <div class="editorial" style="font-size:28px; color:var(--navy); margin-top:2px;">
                  ${isFr ? "Refonte Identité · 12\u202f000\u00a0€" : "Brand Identity · €12,000"}
                </div>
              </div>
              <span class="pill pill-ivory" style="font-size:11.5px;">${copy.s1NoPass}</span>
            </div>

            <div id="c1-prot" class="prot-box">
              <div class="prot-icon">${SHIELD_SVG}</div>
              <div>
                <div style="font-size:16px; font-weight:600; color:var(--peach);">${copy.s1ProtTitle}</div>
                <p style="font-size:14.5px; color:var(--ivory); opacity:0.88; line-height:1.48; margin-top:5px;">${copy.s1ProtBody}</p>
              </div>
            </div>

            <div id="c1-consent" class="consent-row">
              <div id="c1-cbox" class="cbox">${CHECK_SVG}</div>
              <span>${copy.s1Check}</span>
            </div>

            <div style="display:flex; justify-content:space-between; align-items:center;">
              <span id="c1-status" class="pill pill-peach">SENT · v1</span>
              <div id="c1-btn" class="btn btn-coral">${copy.s1Btn}</div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- SCENE 2: VERSIONING v1 -> v2 (9.85 - 15.65s) -->
    <section id="c2" class="scene bg-ivory bg-grid-light">
      <div class="scene-chrome">
        <div class="brand-mini" style="color: var(--navy);">
          ${tangoLoopSvg({ idPrefix: "cl2", width: 38, height: 26, variant: "light" })}
          <span>Tango</span>
        </div>
        <span class="pill pill-coral">${copy.s2Tag}</span>
      </div>

      <div class="v-stage">
        <div id="c2-head">
          <h2 class="editorial" style="font-size: 50px; color: var(--navy);">${copy.s2Title}</h2>
        </div>

        <div class="v-grid">
          <div id="c2-v1" class="v-card v-card-old">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <span class="editorial" style="font-size:32px; color:var(--navy);">${copy.s2V1Title}</span>
              <span id="c2-v1-b" class="pill pill-emerald" style="font-size:11.5px;">✓ ACCEPTED</span>
            </div>
            <div class="mono" style="font-size:38px; font-weight:700; color:var(--navy);">${isFr ? "12\u202f000,00\u00a0€" : "€12,000.00"}</div>
            <div style="font-size:16px; color:var(--slate);">${copy.s2V1Sub}</div>
            <div class="mono" style="font-size:13px; color:var(--slate); padding-top:12px; border-top:1px solid rgba(31,36,64,0.12); display:flex; align-items:center; gap:7px;">
              ${LOCK_SVG} <span>sha256:8f4d9c…21a7 · ${copy.s2V1Note}</span>
            </div>
          </div>

          <div id="c2-arrow" style="display:flex; justify-content:center; align-items:center; opacity:0;">
            <span class="mono" style="font-size:40px; font-weight:700; color:var(--coral);">→</span>
          </div>

          <div id="c2-v2" class="v-card v-card-new" style="opacity:0;">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:10px;">
              <span class="editorial" style="font-size:32px; color:var(--ivory);">${copy.s2V2Title}</span>
              <span class="pill pill-peach-dark" style="font-size:11.5px;">${copy.s2V2Badge}</span>
            </div>
            <div class="mono" style="font-size:40px; font-weight:700; color:var(--peach);">${isFr ? "14\u202f400,00\u00a0€" : "€14,400.00"}</div>
            <div style="display:flex; flex-direction:column; gap:6px;">
              <div style="font-size:16px; color:var(--ivory);">${copy.s2V2Sub}</div>
              <span class="pill pill-coral-dark" style="align-self:flex-start; font-size:12.5px;">${copy.s2V2Delta}</span>
            </div>
            <div class="mono" style="font-size:12px; color:var(--mist); padding-top:12px; border-top:1px solid rgba(168,173,196,0.24); display:flex; align-items:center; gap:7px;">
              ${LOCK_SVG} <span>sha256:3b9e1f…04c8 · ${copy.s2V2Note}</span>
            </div>
          </div>
        </div>

        <div id="c2-foot" style="text-align:center;">
          <span class="pill pill-ivory" style="font-size:15px; padding:10px 20px;">${copy.s2Foot}</span>
        </div>
      </div>
    </section>

    <!-- SCENE 3: 3 CHOICES & HUMAN-ONLY DISPUTE (15.3 - 21.65s) -->
    <section id="c3" class="scene bg-navy bg-grid-dark">
      <div class="scene-chrome">
        <div class="brand-mini" style="color: var(--ivory);">
          ${tangoLoopSvg({ idPrefix: "cl3", width: 38, height: 26, variant: "dark" })}
          <span>Tango</span>
        </div>
        <span class="pill pill-peach-dark">${copy.s3Tag}</span>
      </div>

      <div class="v-stage">
        <div id="c3-head">
          <h2 class="editorial" style="font-size: 50px; color: var(--ivory);">${copy.s3Title}</h2>
        </div>

        <div class="choices-grid">
          <div id="ch-1" class="ch-card">
            <span class="pill pill-emerald-dark" style="align-self:flex-start;">✓ 01</span>
            <div class="editorial" style="font-size: 32px; color: var(--ivory);">${copy.s3C1Title}</div>
            <p style="font-size: 16px; color: var(--mist); line-height: 1.5;">${copy.s3C1Body}</p>
          </div>
          <div id="ch-2" class="ch-card">
            <span class="pill pill-peach-dark" style="align-self:flex-start;">↺ 02</span>
            <div class="editorial" style="font-size: 32px; color: var(--ivory);">${copy.s3C2Title}</div>
            <p style="font-size: 16px; color: var(--mist); line-height: 1.5;">${copy.s3C2Body}</p>
          </div>
          <div id="ch-3" class="ch-card">
            <span class="pill pill-coral-dark" style="align-self:flex-start;">${SCALE_SVG} 03</span>
            <div class="editorial" style="font-size: 32px; color: var(--ivory);">${copy.s3C3Title}</div>
            <p style="font-size: 16px; color: var(--mist); line-height: 1.5;">${copy.s3C3Body}</p>
          </div>
        </div>

        <div id="c3-freeze" class="freeze-banner">
          <div style="display:flex; flex-direction:column; gap:8px;">
            <span class="pill pill-coral-dark" style="align-self:flex-start; font-size:13px;">${LOCK_SVG} ${copy.s3FreezeBadge}</span>
            <div class="editorial" style="font-size: 32px; color: var(--ivory);">${copy.s3FreezeTitle}</div>
            <div style="font-size: 16px; color: var(--mist);">${copy.s3FreezeSub}</div>
          </div>
          <span class="pill pill-emerald-dark" style="font-size:14px; padding:12px 18px; flex-shrink:0;">${SHIELD_SVG} ${copy.s3NoAi}</span>
        </div>
      </div>
    </section>

    <!-- SCENE 4: DECLINING FEES + OUTRO (21.3 - 26.0s) -->
    <section id="c4" class="scene bg-navy bg-grid-dark">
      <div class="v-stage" style="top: 66px; bottom: 52px;">
        <div style="display:flex; justify-content:space-between; align-items:flex-end;">
          <div id="c4-head">
            <span class="eyebrow" style="color: var(--peach); margin-bottom: 10px;">
              <span class="eyebrow-dot"></span>${copy.s4Tag}
            </span>
            <h2 class="editorial" style="font-size: 52px; color: var(--ivory);">${copy.s4Title}</h2>
          </div>
          <div id="c4-logo" style="display:flex; align-items:center; gap:14px;">
            ${tangoLoopSvg({ idPrefix: "cl4", width: 64, height: 44, variant: "dark" })}
            <span class="mono" style="font-size:15px; color:var(--peach); letter-spacing:0.06em;">usetango.fr</span>
          </div>
        </div>

        <div class="tiers-grid">
          ${copy.tiers
            .map(
              ([name, rate, desc], i) => `
            <div id="tier-${i}" class="tier-card ${i === 3 ? "hi" : ""}">
              <span class="mono" style="font-size: 13px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: ${i === 3 ? "var(--coral)" : "var(--peach)"};">
                ${name}
              </span>
              <div class="mono tier-rate" style="color: ${i === 3 ? "var(--navy)" : i === 0 ? "var(--emerald-light)" : "var(--ivory)"};">
                ${rate}
              </div>
              <div style="font-size: 15px; line-height: 1.4; color: ${i === 3 ? "rgba(31,36,64,0.8)" : "var(--mist)"}; border-top: 1px solid ${i === 3 ? "rgba(31,36,64,0.16)" : "rgba(168,173,196,0.22)"}; padding-top: 14px;">
                ${desc}
              </div>
            </div>`
            )
            .join("")}
        </div>

        <div id="c4-foot" style="text-align:center;">
          <span class="pill pill-dark" style="font-size:14.5px; padding:10px 20px; color:var(--peach);">${copy.s4Split}</span>
        </div>
      </div>
    </section>
  `;

  const renderScript = /* js */ `
    const COPY = ${JSON.stringify({
      s1Btn: copy.s1Btn,
      s1BtnDone: copy.s1BtnDone,
      s2V1Badge: copy.s2V1Badge,
    })};

    window.__setTime = function(t) {
      hideCursor();

      // Scene 0: 0 -> 3.6
      const t0 = setScene('c0', t, 0, 3.65, 0, 0.35);
      if (t0 >= 0) {
        animateLogo('cl0', t0, 0.08, 1.0);
        reveal('c0-eye', t0, 0.15, 0.45, 12);
        reveal('c0-title', t0, 0.3, 0.65, 24);
        reveal('c0-sub', t0, 0.6, 0.58, 16);
        reveal('c0-pills', t0, 0.9, 0.55, 14);
      }

      // Scene 1: 3.3 -> 10.2
      const t1 = setScene('c1', t, 3.3, 10.2, 0.38, 0.36);
      if (t1 >= 0) {
        reveal('c1-title', t1, 0.12, 0.58, 20);
        reveal('c1-desc', t1, 0.32, 0.56, 16);
        reveal('c1-win', t1, 0.18, 0.65, 24, 0, 0.98);
        reveal('c1-prot', t1, 0.72, 0.5, 14);

        const chkAt = 3.5; // global 6.8s
        const clickAt = 4.8; // global 8.1s
        const isChecked = t1 >= chkAt;
        const isAccepted = t1 >= clickAt;

        const cbox = $('c1-cbox');
        cbox.className = isChecked ? 'cbox checked' : 'cbox';
        $('c1-consent').style.background = isChecked ? '#F0FDF9' : '#FAF8F5';
        $('c1-consent').style.borderColor = isChecked ? 'rgba(5,150,105,0.38)' : 'rgba(31,36,64,0.2)';

        const btn = $('c1-btn');
        btn.className = isAccepted ? 'btn btn-emerald' : 'btn btn-coral';
        btn.textContent = isAccepted ? '✓ ' + COPY.s1BtnDone : COPY.s1Btn;
        btn.style.transform = (t1 >= clickAt - 0.07 && t1 < clickAt + 0.12) ? 'scale(0.96)' : 'scale(1)';

        const st = $('c1-status');
        st.className = isAccepted ? 'pill pill-emerald' : 'pill pill-peach';
        st.textContent = isAccepted ? '✓ ACCEPTED · v1' : 'SENT · v1';

        // Cursor: move to checkbox -> check -> move to accept button -> click
        if (t1 >= 2.2 && t1 <= 6.2) {
          const rb = cbox.getBoundingClientRect();
          const rx = rb.left + rb.width / 2;
          const ry = rb.top + rb.height / 2;
          const rbtn = btn.getBoundingClientRect();
          const bx = rbtn.left + rbtn.width * 0.5;
          const by = rbtn.top + rbtn.height * 0.52;

          let cx, cy, cs = 1;
          if (t1 < chkAt + 0.3) {
            const m = easeInOut(prog(t1, 2.3, chkAt - 0.1));
            cx = lerp(rx - 90, rx, m);
            cy = lerp(ry + 90, ry, m);
            if (t1 >= chkAt - 0.06 && t1 <= chkAt + 0.12) cs = 0.85;
            setRipple(rx, ry, t1, chkAt, '#059669');
          } else {
            const m = easeInOut(prog(t1, chkAt + 0.35, clickAt - 0.1));
            cx = lerp(rx, bx, m);
            cy = lerp(ry, by, m);
            if (t1 >= clickAt - 0.06 && t1 <= clickAt + 0.12) cs = 0.85;
            setRipple(bx, by, t1, clickAt, '#059669');
          }
          const cop = Math.min(prog(t1, 2.2, 2.5), 1 - prog(t1, 5.7, 6.15));
          setCursor(cx, cy, cop, cs);
        }
      }

      // Scene 2: 9.85 -> 15.65
      const t2 = setScene('c2', t, 9.85, 15.65, 0.38, 0.36);
      if (t2 >= 0) {
        reveal('c2-head', t2, 0.08, 0.52, 16);
        const shiftP = easeInOut(prog(t2, 2.1, 2.85)); // around global 12.2s
        const v1 = $('c2-v1');
        const enter1 = easeExpo(prog(t2, 0.25, 0.85));
        v1.style.opacity = lerp(enter1, 0.68, shiftP).toFixed(4);
        v1.style.transform = 'translateX(' + lerp(280, 0, shiftP).toFixed(1) + 'px) translateY(' + lerp(20, 0, enter1).toFixed(1) + 'px) scale(' + lerp(1.03, 0.96, shiftP).toFixed(4) + ')';

        const vb = $('c2-v1-b');
        if (t2 >= 2.35) {
          vb.className = 'pill pill-ivory';
          vb.style.fontSize = '11.5px';
          vb.textContent = COPY.s2V1Badge;
        } else {
          vb.className = 'pill pill-emerald';
          vb.style.fontSize = '11.5px';
          vb.textContent = '✓ ACCEPTED';
        }

        const arr = $('c2-arrow');
        arr.style.opacity = easeOut(prog(t2, 2.5, 2.95)).toFixed(4);
        reveal('c2-v2', t2, 2.6, 0.62, 16, 26, 0.96); // global 12.45s
        reveal('c2-foot', t2, 3.4, 0.5, 12);
      }

      // Scene 3: 15.3 -> 21.65
      const t3 = setScene('c3', t, 15.3, 21.65, 0.38, 0.36);
      if (t3 >= 0) {
        reveal('c3-head', t3, 0.08, 0.5, 16);
        reveal('ch-1', t3, 0.28, 0.5, 20);
        reveal('ch-2', t3, 0.48, 0.5, 20);
        reveal('ch-3', t3, 0.68, 0.5, 20);

        const focusAt = 2.7; // global 18.0s
        const fp = easeOut(prog(t3, focusAt, focusAt + 0.45));
        $('ch-1').style.opacity = (easeExpo(prog(t3, 0.28, 0.78)) * lerp(1, 0.58, fp)).toFixed(4);
        $('ch-2').style.opacity = (easeExpo(prog(t3, 0.48, 0.98)) * lerp(1, 0.58, fp)).toFixed(4);
        const ch3 = $('ch-3');
        ch3.style.borderColor = t3 >= focusAt ? '#E85D3D' : 'rgba(168,173,196,0.24)';
        ch3.style.background = t3 >= focusAt ? 'rgba(232,93,61,0.16)' : 'rgba(250,246,240,0.05)';

        if (t3 >= 3.05) {
          reveal('c3-freeze', t3, 3.05, 0.58, 18); // global 18.35s
        } else {
          $('c3-freeze').style.opacity = '0';
        }
      }

      // Scene 4: 21.3 -> 26.0
      const t4 = setScene('c4', t, 21.3, 26.1, 0.4, 0);
      if (t4 >= 0) {
        reveal('c4-head', t4, 0.08, 0.5, 16);
        animateLogo('cl4', t4, 0.15, 0.9);
        reveal('c4-logo', t4, 0.1, 0.5, 10);

        // Cascade in sync with audio clicks: 21.5, 22.3, 22.9, 23.5
        [0.2, 0.95, 1.55, 2.15].forEach((ts, idx) => {
          reveal('tier-' + idx, t4, ts, 0.52, 28, 0, 0.96);
        });
        reveal('c4-foot', t4, 2.65, 0.5, 14);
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
