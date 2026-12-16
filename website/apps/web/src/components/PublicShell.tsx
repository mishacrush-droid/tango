"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Globe, Menu, ShieldCheck, X } from "lucide-react";
import { TangoLoopMark } from "@tango/ui";

const FR_TO_EN_ROUTES: Record<string, string> = {
  "/": "/en",
  "/produit": "/en/product",
  "/tarifs": "/en/pricing",
  "/securite": "/en/security",
  "/pilote": "/en/pilot",
  "/faq": "/en/faq",
  "/ressources": "/en/resources",
  "/mentions-legales": "/en/legal",
  "/confidentialite": "/en/privacy",
  "/cookies": "/en/cookies",
  "/login": "/en/login",
  "/sandbox": "/en/sandbox",
};

const EN_TO_FR_ROUTES: Record<string, string> = Object.fromEntries(
  Object.entries(FR_TO_EN_ROUTES).map(([fr, en]) => [en, fr])
);

function normalizePath(path: string): string {
  if (!path) return "/";
  const clean = path.split("?")[0]?.split("#")[0] ?? "/";
  if (clean.length > 1 && clean.endsWith("/")) {
    return clean.slice(0, -1);
  }
  return clean;
}

export function PublicShell({
  locale = "fr",
  currentPath = "/",
  children,
}: {
  locale?: "fr" | "en";
  currentPath?: string;
  children: React.ReactNode;
}) {
  const pathnameFromHook = usePathname();
  const activePath = normalizePath(pathnameFromHook || currentPath);
  const isFr = locale === "fr";

  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const menuBtnRef = useRef<HTMLButtonElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const drawerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 10);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [activePath]);

  useEffect(() => {
    if (!mobileMenuOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusTimer = setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 15);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMobileMenuOpen(false);
        menuBtnRef.current?.focus();
        return;
      }
      if (event.key === "Tab" && drawerRef.current) {
        const focusables = Array.from(
          drawerRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusables.length === 0) return;
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileMenuOpen]);

  const navItems: Array<{ href: string; label: string }> = isFr
    ? [
        { href: "/produit", label: "Produit · Séquestre" },
        { href: "/tarifs", label: "Tarifs" },
        { href: "/securite", label: "Sécurité" },
        { href: "/ressources", label: "Ressources" },
        { href: "/faq", label: "FAQ" },
        { href: "/sandbox", label: "Sandbox" },
      ]
    : [
        { href: "/en/product", label: "Product · Séquestre" },
        { href: "/en/pricing", label: "Pricing" },
        { href: "/en/security", label: "Security" },
        { href: "/en/resources", label: "Resources" },
        { href: "/en/faq", label: "FAQ" },
        { href: "/en/sandbox", label: "Sandbox" },
      ];

  const langSwitchHref = isFr
    ? FR_TO_EN_ROUTES[activePath] ?? "/en"
    : EN_TO_FR_ROUTES[activePath] ?? "/";

  const langSwitchTitle = isFr ? "Switch to English" : "Passer en français";

  const isNavItemActive = (href: string): boolean => {
    const target = normalizePath(href);
    if (target === "/" || target === "/en") {
      return activePath === target;
    }
    return activePath === target || activePath.startsWith(`${target}/`);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF6F0] text-[#1F2440]">
      <header
        data-shell-chrome="true"
        className={`sticky top-0 z-30 backdrop-blur-md transition-all duration-200 ${
          scrolled
            ? "bg-[#FAF6F0]/95 border-b border-[#1F2440]/22 shadow-[0_6px_24px_-12px_rgba(31,36,64,0.14)]"
            : "bg-[#FAF6F0]/90 border-b border-[#1F2440]/12"
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <Link
            href={isFr ? "/" : "/en"}
            className="flex items-center gap-2.5 sm:gap-3 group shrink-0"
          >
            <TangoLoopMark
              variant="light"
              className="w-9 h-7 transition-transform duration-200 group-hover:scale-105"
            />
            <div className="flex items-center">
              <span className="font-editorial text-2xl tracking-tight text-[#1F2440]">
                Tango
              </span>
              <span className="hidden sm:inline-block ml-2.5 text-[10px] font-mono uppercase tracking-widest text-[#6B7290] bg-[#FAF8F5] border border-[#1F2440]/20 px-1.5 py-0.5 rounded-sm">
                Séquestre
              </span>
            </div>
          </Link>

          <nav
            aria-label={isFr ? "Navigation principale" : "Primary navigation"}
            className="hidden lg:flex items-center gap-1 xl:gap-2 text-sm font-medium"
          >
            {navItems.map((item) => {
              const active = isNavItemActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`relative inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm transition-colors whitespace-nowrap ${
                    active
                      ? "text-[#1F2440] font-semibold bg-[#1F2440]/[0.05]"
                      : "text-[#1F2440]/80 hover:text-[#1F2440] hover:bg-[#1F2440]/[0.03]"
                  }`}
                >
                  <span>{item.label}</span>
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-2.5 -bottom-[13px] h-[2px] bg-[#E85D3D]"
                    />
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <Link
              href={langSwitchHref}
              data-testid="public-lang-switch"
              title={langSwitchTitle}
              aria-label={langSwitchTitle}
              className="tango-btn-press inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-mono uppercase border border-[#1F2440]/25 hover:border-[#1F2440] bg-white/70 text-[#1F2440] rounded-sm"
            >
              <Globe
                className="w-3 h-3 text-[#6B7290] hidden sm:inline"
                aria-hidden="true"
              />
              <span>{isFr ? "EN" : "FR"}</span>
            </Link>

            <Link
              href={isFr ? "/login" : "/en/login"}
              className="tango-btn-press hidden sm:inline-flex items-center px-3 py-1.5 text-xs sm:text-sm font-medium border border-[#1F2440]/30 hover:border-[#1F2440] hover:bg-[#1F2440]/5 text-[#1F2440] rounded-sm"
            >
              {isFr ? "Connexion" : "Sign in"}
            </Link>

            <Link
              href={isFr ? "/pilote" : "/en/pilot"}
              className="tango-btn-press hidden md:inline-flex items-center px-3.5 py-1.5 text-xs sm:text-sm font-medium bg-[#E85D3D] hover:bg-[#d14c2d] text-[#FAF6F0] rounded-sm shadow-sm"
            >
              {isFr ? "Rejoindre le pilote" : "Join the pilot"}
            </Link>

            <button
              ref={menuBtnRef}
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-controls="public-mobile-drawer"
              aria-label={
                mobileMenuOpen
                  ? isFr
                    ? "Fermer le menu de navigation"
                    : "Close navigation menu"
                  : isFr
                    ? "Ouvrir le menu de navigation"
                    : "Open navigation menu"
              }
              className="tango-btn-press lg:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono uppercase border border-[#1F2440]/25 hover:border-[#1F2440] bg-white/80 text-[#1F2440] rounded-sm"
            >
              {mobileMenuOpen ? (
                <X className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Menu className="w-4 h-4" aria-hidden="true" />
              )}
              <span>Menu</span>
            </button>
          </div>
        </div>
      </header>

      {/* Keyboard-Accessible Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden bg-[#1F2440]/50 backdrop-blur-[2px] tango-overlay-enter"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setMobileMenuOpen(false);
            }
          }}
        >
          <div
            id="public-mobile-drawer"
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-label={isFr ? "Menu principal mobile" : "Mobile main menu"}
            className="tango-drawer-enter-right ml-auto h-full w-full max-w-xs bg-[#FAF6F0] text-[#1F2440] border-l border-[#1F2440]/20 shadow-2xl flex flex-col justify-between p-5 overflow-y-auto"
          >
            <div className="space-y-6">
              <div className="flex items-center justify-between border-b border-[#1F2440]/15 pb-4">
                <div className="flex items-center gap-2.5">
                  <TangoLoopMark variant="light" className="w-8 h-6" />
                  <span className="font-editorial text-xl">Tango</span>
                </div>
                <button
                  ref={closeBtnRef}
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    menuBtnRef.current?.focus();
                  }}
                  aria-label={isFr ? "Fermer le menu" : "Close menu"}
                  className="p-1.5 border border-[#1F2440]/20 hover:border-[#1F2440] rounded-sm text-[#1F2440]"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <nav
                aria-label={isFr ? "Navigation mobile" : "Mobile navigation"}
                className="flex flex-col gap-1"
              >
                {navItems.map((item) => {
                  const active = isNavItemActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      onClick={() => setMobileMenuOpen(false)}
                      className={`px-3 py-2.5 rounded-sm text-sm font-medium flex items-center justify-between transition-colors ${
                        active
                          ? "bg-[#1F2440] text-[#FAF6F0]"
                          : "text-[#1F2440] hover:bg-[#1F2440]/5"
                      }`}
                    >
                      <span>{item.label}</span>
                      {active && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#E85D3D]" />
                      )}
                    </Link>
                  );
                })}
              </nav>

              <div className="pt-4 border-t border-[#1F2440]/15 space-y-2.5">
                <Link
                  href={isFr ? "/pilote" : "/en/pilot"}
                  onClick={() => setMobileMenuOpen(false)}
                  className="tango-btn-press w-full inline-flex items-center justify-center px-4 py-2.5 text-sm font-medium bg-[#E85D3D] hover:bg-[#d14c2d] text-[#FAF6F0] rounded-sm"
                >
                  {isFr ? "Rejoindre le pilote" : "Join the pilot"}
                </Link>
                <Link
                  href={isFr ? "/sandbox" : "/en/sandbox"}
                  onClick={() => setMobileMenuOpen(false)}
                  className="tango-btn-press w-full inline-flex items-center justify-center px-4 py-2.5 text-sm font-medium bg-[#1F2440] text-[#FAF6F0] rounded-sm"
                >
                  {isFr ? "Essayer le Sandbox" : "Try Interactive Sandbox"}
                </Link>
                <Link
                  href={isFr ? "/login" : "/en/login"}
                  onClick={() => setMobileMenuOpen(false)}
                  className="tango-btn-press w-full inline-flex items-center justify-center px-4 py-2.5 text-sm font-medium bg-white border border-[#1F2440]/30 hover:border-[#1F2440] text-[#1F2440] rounded-sm"
                >
                  {isFr ? "Connexion membres" : "Member sign-in"}
                </Link>
              </div>
            </div>

            <div className="pt-6 border-t border-[#1F2440]/15 space-y-3 text-xs font-mono text-[#6B7290]">
              <div className="flex items-center justify-between">
                <span>{isFr ? "Langue" : "Language"}</span>
                <Link
                  href={langSwitchHref}
                  onClick={() => setMobileMenuOpen(false)}
                  className="px-2.5 py-1 border border-[#1F2440]/25 text-[#1F2440] bg-white rounded-sm uppercase"
                >
                  {isFr ? "English (EN)" : "Français (FR)"}
                </Link>
              </div>
              <p className="text-[11px] leading-relaxed">
                {isFr
                  ? "Architecture de cantonnement PSP agréé UE · Tango n'encaisse jamais de fonds pour compte de tiers."
                  : "EU-licensed PSP safeguarding model · Tango never holds third-party funds."}
              </p>
            </div>
          </div>
        </div>
      )}

      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 focus:outline-none"
      >
        {children}
      </main>

      <footer
        data-shell-chrome="true"
        className="bg-[#1F2440] text-[#FAF6F0] border-t border-[#6B7290]/30 pt-14 pb-10 px-4 sm:px-6 lg:px-8"
      >
        <div className="max-w-7xl mx-auto space-y-10">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-10">
            {/* Brand & Safeguarding Posture Anchor */}
            <div className="lg:col-span-5 space-y-4">
              <div className="flex items-center gap-3">
                <TangoLoopMark variant="dark" className="w-9 h-7" />
                <span className="font-editorial text-2xl tracking-tight">
                  Tango
                </span>
              </div>

              <p className="text-sm text-[#A8ADC4] max-w-md leading-relaxed">
                {isFr
                  ? "La confiance se danse à deux. Sécurisez vos revenus freelances avant que le travail ne commence grâce au séquestre par jalons construit autour de l'acompte français."
                  : "Trust takes two. Secure freelance income before work starts with milestone payment protection built around the French acompte."}
              </p>

              <div className="inline-flex items-start gap-2.5 bg-[#FAF6F0]/[0.06] border border-[#F2B880]/30 rounded-sm p-3 max-w-md">
                <ShieldCheck
                  className="w-4 h-4 text-[#F2B880] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-[#F2B880] font-semibold">
                    {isFr
                      ? "Cantonnement PSP Agréé UE · Déploiement Cohorte Pilote"
                      : "EU-Licensed PSP Safeguarding · Pilot Cohort Rollout"}
                  </div>
                  <p className="text-xs text-[#A8ADC4] leading-relaxed">
                    {isFr
                      ? "Tango n'encaisse jamais de fonds pour compte de tiers en son nom propre. L'activation des flux réels s'effectue auprès des membres du pilote au fil de l'enregistrement d'agent PSP auprès de l'ACPR (CMF art. L. 523-1)."
                      : "Tango never holds third-party funds in its own name. Live payment activation rolls out progressively to invited pilot members upon ACPR PSP-agent registration (CMF art. L. 523-1)."}
                  </p>
                </div>
              </div>
            </div>

            {/* Product & Pricing */}
            <div className="lg:col-span-2 space-y-3 text-sm">
              <div className="font-mono text-xs uppercase tracking-wider text-[#F2B880]">
                {isFr ? "Produit" : "Product"}
              </div>
              <ul className="space-y-2 text-[#A8ADC4]">
                <li>
                  <Link
                    href={isFr ? "/produit" : "/en/product"}
                    className="hover:text-white transition-colors"
                  >
                    Tango Séquestre
                  </Link>
                </li>
                <li>
                  <Link
                    href={isFr ? "/tarifs" : "/en/pricing"}
                    className="hover:text-white transition-colors"
                  >
                    {isFr ? "Tarifs & Simulateur" : "Pricing & Calculator"}
                  </Link>
                </li>
                <li>
                  <Link
                    href={isFr ? "/securite" : "/en/security"}
                    className="hover:text-white transition-colors"
                  >
                    {isFr ? "Sécurité & Architecture" : "Security & Architecture"}
                  </Link>
                </li>
                <li>
                  <Link
                    href={isFr ? "/pilote" : "/en/pilot"}
                    className="hover:text-white transition-colors"
                  >
                    {isFr ? "Programme Pilote" : "Pilot Cohort"}
                  </Link>
                </li>
              </ul>
            </div>

            {/* Resources & Interactive Sandbox */}
            <div className="lg:col-span-2 space-y-3 text-sm">
              <div className="font-mono text-xs uppercase tracking-wider text-[#F2B880]">
                {isFr ? "Ressources & Accès" : "Resources & Access"}
              </div>
              <ul className="space-y-2 text-[#A8ADC4]">
                <li>
                  <Link
                    href={isFr ? "/ressources" : "/en/resources"}
                    className="hover:text-white transition-colors"
                  >
                    {isFr ? "Guides & Références" : "Guides & Legal Sources"}
                  </Link>
                </li>
                <li>
                  <Link
                    href={isFr ? "/faq" : "/en/faq"}
                    className="hover:text-white transition-colors"
                  >
                    FAQ
                  </Link>
                </li>
                <li>
                  <Link
                    href={isFr ? "/sandbox" : "/en/sandbox"}
                    className="hover:text-white transition-colors inline-flex items-center gap-1"
                  >
                    <span>
                      {isFr ? "Sandbox Interactif" : "Interactive Sandbox"}
                    </span>
                    <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                  </Link>
                </li>
                <li>
                  <Link
                    href={isFr ? "/login" : "/en/login"}
                    className="hover:text-white transition-colors inline-flex items-center gap-1"
                  >
                    <span>
                      {isFr ? "Connexion Membres" : "Member Sign-In"}
                    </span>
                    <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                  </Link>
                </li>
              </ul>
            </div>

            {/* Legal & Privacy */}
            <div className="lg:col-span-3 space-y-3 text-sm">
              <div className="font-mono text-xs uppercase tracking-wider text-[#F2B880]">
                {isFr ? "Cadre Légal & RGPD" : "Legal & Privacy"}
              </div>
              <ul className="space-y-2 text-[#A8ADC4]">
                <li>
                  <Link
                    href={isFr ? "/mentions-legales" : "/en/legal"}
                    className="hover:text-white transition-colors"
                  >
                    {isFr ? "Mentions légales" : "Legal Notice"}
                  </Link>
                </li>
                <li>
                  <Link
                    href={isFr ? "/confidentialite" : "/en/privacy"}
                    className="hover:text-white transition-colors"
                  >
                    {isFr ? "Politique de confidentialité" : "Privacy Policy"}
                  </Link>
                </li>
                <li>
                  <Link
                    href={isFr ? "/cookies" : "/en/cookies"}
                    className="hover:text-white transition-colors"
                  >
                    {isFr ? "Politique de cookies" : "Cookie Policy"}
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 border-t border-[#6B7290]/25 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs font-mono text-[#A8ADC4]">
            <span>
              © {new Date().getFullYear()} Tango ·{" "}
              {isFr
                ? "Système financier pour travailleurs indépendants (France & UE)"
                : "Financial operating system for independent workers (France & EU)"}
            </span>
            <div className="flex items-center gap-4">
              <Link
                href={langSwitchHref}
                className="hover:text-white transition-colors uppercase"
              >
                {isFr ? "English (/en)" : "Français (/)"}
              </Link>
              <span className="text-[#6B7290]" aria-hidden="true">
                ·
              </span>
              <span className="text-[#F2B880]">
                {isFr ? "HÉBERGEMENT UE · RGPD" : "EU HOSTED · GDPR"}
              </span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
