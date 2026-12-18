"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Globe, Menu, ShieldCheck, Sparkles, X } from "lucide-react";
import { TangoLogo } from "@tango/ui";
import { motion } from "@/components/ui/MotionPrimitives";

const FR_TO_EN_ROUTES: Record<string, string> = {
  "/": "/en",
  "/produit": "/en/product",
  "/tarifs": "/en/pricing",
  "/securite": "/en/security",
  "/pilote": "/en/pilot",
  "/faq": "/en/faq",
  "/ressources": "/en/resources",
  "/mentions-legales": "/en/legal",
  "/cgu": "/en/terms",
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
      setScrolled(window.scrollY > 12);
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

  const navItems: Array<{ href: string; label: string; highlight?: boolean }> = isFr
    ? [
        { href: "/produit", label: "Produit" },
        { href: "/tarifs", label: "Tarifs" },
        { href: "/securite", label: "Sécurité" },
        { href: "/ressources", label: "Ressources" },
        { href: "/faq", label: "FAQ" },
        { href: "/sandbox", label: "Sandbox", highlight: true },
      ]
    : [
        { href: "/en/product", label: "Product" },
        { href: "/en/pricing", label: "Pricing" },
        { href: "/en/security", label: "Security" },
        { href: "/en/resources", label: "Resources" },
        { href: "/en/faq", label: "FAQ" },
        { href: "/en/sandbox", label: "Sandbox", highlight: true },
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
    <div className="min-h-screen flex flex-col bg-[#FFFDF9] text-[#141833]">
      <header
        data-shell-chrome="true"
        className={`sticky top-0 z-30 transition-all duration-300 ${
          scrolled
            ? "bg-[#FFFDF9]/95 backdrop-blur-xl border-b border-[#141833]/10 shadow-[0_10px_30px_-14px_rgba(20,24,51,0.12)]"
            : "bg-[#FFFDF9]/85 backdrop-blur-md border-b border-[#141833]/[0.06]"
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-[68px] flex items-center justify-between gap-3">
          <Link
            href={isFr ? "/" : "/en"}
            className="group shrink-0 focus:outline-none"
          >
            <TangoLogo variant="light" subtitle="Séquestre" size="md" />
          </Link>

          <nav
            aria-label={isFr ? "Navigation principale" : "Primary navigation"}
            className="hidden lg:flex items-center gap-1 p-1 rounded-full bg-[#141833]/[0.04] border border-[#141833]/[0.07] text-sm font-medium"
          >
            {navItems.map((item) => {
              const active = isNavItemActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`relative inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full transition-colors whitespace-nowrap ${
                    active
                      ? "text-[#FFFDF9] font-semibold"
                      : "text-[#141833]/75 hover:text-[#141833]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="public-nav-pill"
                      transition={{ type: "spring", stiffness: 400, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-[#141833] shadow-sm"
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-1.5">
                    {item.highlight && (
                      <Sparkles
                        className={`w-3.5 h-3.5 ${
                          active ? "text-[#FFB067]" : "text-[#635BFF]"
                        }`}
                        aria-hidden="true"
                      />
                    )}
                    <span>{item.label}</span>
                  </span>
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
              className="tango-btn-press inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono font-semibold uppercase border border-[#141833]/15 hover:border-[#635BFF]/50 bg-white text-[#141833] rounded-full shadow-sm"
            >
              <Globe
                className="w-3.5 h-3.5 text-[#635BFF] hidden sm:inline"
                aria-hidden="true"
              />
              <span>{isFr ? "EN" : "FR"}</span>
            </Link>

            <Link
              href={isFr ? "/login" : "/en/login"}
              className="tango-btn-press hidden sm:inline-flex items-center px-3.5 py-1.5 text-xs sm:text-sm font-medium border border-[#141833]/15 hover:border-[#141833]/40 bg-white hover:bg-[#141833]/[0.03] text-[#141833] rounded-full"
            >
              {isFr ? "Connexion" : "Sign in"}
            </Link>

            <Link
              href={isFr ? "/pilote" : "/en/pilot"}
              className="tango-btn-press tango-btn-coral hidden md:inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold !rounded-full"
            >
              <span>{isFr ? "Rejoindre le pilote" : "Join the pilot"}</span>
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
              className="tango-btn-press lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono uppercase border border-[#141833]/15 hover:border-[#141833] bg-white text-[#141833] rounded-full shadow-sm"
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
          className="fixed inset-0 z-40 lg:hidden bg-[#141833]/55 backdrop-blur-sm tango-overlay-enter"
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
            className="tango-drawer-enter-right ml-auto h-full w-full max-w-xs bg-[#FFFDF9] text-[#141833] border-l border-[#141833]/12 shadow-2xl flex flex-col justify-between p-5 overflow-y-auto"
          >
            <div className="space-y-6">
              <div className="flex items-center justify-between border-b border-[#141833]/10 pb-4">
                <TangoLogo variant="light" size="sm" />
                <button
                  ref={closeBtnRef}
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    menuBtnRef.current?.focus();
                  }}
                  aria-label={isFr ? "Fermer le menu" : "Close menu"}
                  className="p-2 border border-[#141833]/15 hover:border-[#141833] rounded-full text-[#141833]"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <nav
                aria-label={isFr ? "Navigation mobile" : "Mobile navigation"}
                className="flex flex-col gap-1.5"
              >
                {navItems.map((item) => {
                  const active = isNavItemActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      onClick={() => setMobileMenuOpen(false)}
                      className={`px-3.5 py-2.5 rounded-xl text-sm font-medium flex items-center justify-between transition-colors ${
                        active
                          ? "bg-[#141833] text-[#FFFDF9]"
                          : "text-[#141833] hover:bg-[#141833]/[0.05]"
                      }`}
                    >
                      <span className="inline-flex items-center gap-2">
                        {item.highlight && (
                          <Sparkles
                            className="w-3.5 h-3.5 text-[#FF5436]"
                            aria-hidden="true"
                          />
                        )}
                        <span>{item.label}</span>
                      </span>
                      {active && (
                        <span className="w-2 h-2 rounded-full bg-[#10B981]" />
                      )}
                    </Link>
                  );
                })}
              </nav>

              <div className="pt-4 border-t border-[#141833]/10 space-y-2.5">
                <Link
                  href={isFr ? "/pilote" : "/en/pilot"}
                  onClick={() => setMobileMenuOpen(false)}
                  className="tango-btn-press tango-btn-coral w-full inline-flex items-center justify-center px-4 py-2.5 text-sm font-semibold"
                >
                  {isFr ? "Rejoindre le pilote" : "Join the pilot"}
                </Link>
                <Link
                  href={isFr ? "/sandbox" : "/en/sandbox"}
                  onClick={() => setMobileMenuOpen(false)}
                  className="tango-btn-press w-full inline-flex items-center justify-center px-4 py-2.5 text-sm font-semibold bg-[#141833] text-[#FFFDF9] rounded-xl"
                >
                  {isFr ? "Essayer le Sandbox" : "Try Interactive Sandbox"}
                </Link>
                <Link
                  href={isFr ? "/login" : "/en/login"}
                  onClick={() => setMobileMenuOpen(false)}
                  className="tango-btn-press w-full inline-flex items-center justify-center px-4 py-2.5 text-sm font-medium bg-white border border-[#141833]/20 text-[#141833] rounded-xl"
                >
                  {isFr ? "Connexion membres" : "Member sign-in"}
                </Link>
              </div>
            </div>

            <div className="pt-5 border-t border-[#141833]/10 space-y-3 text-xs font-mono text-[#5E6687]">
              <div className="flex items-center justify-between">
                <span>{isFr ? "Langue" : "Language"}</span>
                <Link
                  href={langSwitchHref}
                  onClick={() => setMobileMenuOpen(false)}
                  className="px-3 py-1 border border-[#141833]/20 text-[#141833] bg-white rounded-full uppercase"
                >
                  {isFr ? "English (EN)" : "Français (FR)"}
                </Link>
              </div>
              <p className="text-[11px] leading-relaxed">
                {isFr
                  ? "Cantonnement PSP agréé UE · Zéro détention directe des fonds."
                  : "EU-licensed PSP safeguarding · Zero direct fund custody."}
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
        className="tango-aurora-section border-t border-white/10 pt-14 pb-10 px-4 sm:px-6 lg:px-8"
      >
        <div className="max-w-7xl mx-auto space-y-10">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-10">
            {/* Brand & Compact Safeguarding Pill */}
            <div className="lg:col-span-5 space-y-4">
              <TangoLogo variant="dark" subtitle="France & UE" size="md" />

              <p className="text-sm text-[#C3CAE8] max-w-md leading-relaxed">
                {isFr
                  ? "La confiance se danse à deux. Sécurisez l'acompte et chaque jalon de mission avant de livrer."
                  : "Trust takes two. Secure your deposit and every project milestone before you deliver."}
              </p>

              <div className="inline-flex items-start gap-2.5 tango-glass-dark rounded-2xl p-3.5 max-w-md">
                <ShieldCheck
                  className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <p className="text-xs text-[#C3CAE8] leading-relaxed">
                  {isFr
                    ? "Cantonnement via PSP agréé UE (CMF art. L. 523-1) — Tango n'encaisse jamais de fonds pour compte de tiers. Ouverture progressive aux membres du pilote."
                    : "Segregated safeguarding via EU-licensed PSP (CMF art. L. 523-1) — Tango never holds third-party funds. Rolling out progressively to pilot members."}
                </p>
              </div>
            </div>

            {/* Product */}
            <div className="lg:col-span-2 space-y-3 text-sm">
              <div className="font-mono text-xs uppercase tracking-wider text-[#FFB067]">
                {isFr ? "Produit" : "Product"}
              </div>
              <ul className="space-y-2 text-[#C3CAE8]">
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
                    {isFr ? "Sécurité" : "Security"}
                  </Link>
                </li>
                <li>
                  <Link
                    href={isFr ? "/pilote" : "/en/pilot"}
                    className="hover:text-white transition-colors"
                  >
                    {isFr ? "Cohorte Pilote" : "Pilot Cohort"}
                  </Link>
                </li>
              </ul>
            </div>

            {/* Resources & Sandbox */}
            <div className="lg:col-span-2 space-y-3 text-sm">
              <div className="font-mono text-xs uppercase tracking-wider text-[#FFB067]">
                {isFr ? "Accès" : "Explore"}
              </div>
              <ul className="space-y-2 text-[#C3CAE8]">
                <li>
                  <Link
                    href={isFr ? "/sandbox" : "/en/sandbox"}
                    className="hover:text-white transition-colors inline-flex items-center gap-1 text-[#10B981] font-medium"
                  >
                    <span>
                      {isFr ? "Sandbox Interactif" : "Interactive Sandbox"}
                    </span>
                    <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                </li>
                <li>
                  <Link
                    href={isFr ? "/ressources" : "/en/resources"}
                    className="hover:text-white transition-colors"
                  >
                    {isFr ? "Guides & Loi B2B" : "Guides & B2B Law"}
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
                    href={isFr ? "/login" : "/en/login"}
                    className="hover:text-white transition-colors inline-flex items-center gap-1"
                  >
                    <span>{isFr ? "Connexion" : "Sign In"}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                </li>
              </ul>
            </div>

            {/* Legal */}
            <div className="lg:col-span-3 space-y-3 text-sm">
              <div className="font-mono text-xs uppercase tracking-wider text-[#FFB067]">
                {isFr ? "Cadre Légal & RGPD" : "Legal & Privacy"}
              </div>
              <ul className="space-y-2 text-[#C3CAE8]">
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
                    href={isFr ? "/cgu" : "/en/terms"}
                    className="hover:text-white transition-colors"
                  >
                    {isFr ? "CGU (Projet)" : "Terms of Service"}
                  </Link>
                </li>
                <li>
                  <Link
                    href={isFr ? "/confidentialite" : "/en/privacy"}
                    className="hover:text-white transition-colors"
                  >
                    {isFr ? "Confidentialité" : "Privacy Policy"}
                  </Link>
                </li>
                <li>
                  <Link
                    href={isFr ? "/cookies" : "/en/cookies"}
                    className="hover:text-white transition-colors"
                  >
                    {isFr ? "Cookies" : "Cookies"}
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 border-t border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs font-mono text-[#A5AED0]">
            <span>
              © {new Date().getFullYear()} Tango ·{" "}
              {isFr
                ? "Séquestre B2B par jalons (France & UE)"
                : "B2B milestone payment protection (France & EU)"}
            </span>
            <div className="flex items-center gap-3">
              <Link
                href={langSwitchHref}
                className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/15 text-white transition-colors uppercase"
              >
                {isFr ? "English" : "Français"}
              </Link>
              <span className="px-2.5 py-1 rounded-full bg-[#10B981]/15 text-[#6EE7B7] border border-[#10B981]/30">
                {isFr ? "HÉBERGÉ EN UE · RGPD" : "EU HOSTED · GDPR"}
              </span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
