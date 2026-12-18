"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  Bell,
  Briefcase,
  ExternalLink,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Settings,
  Shield,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { TangoLogo, TestModeWorkspaceBar } from "@tango/ui";

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "TG";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

export function AppShell({
  user,
  currentPath,
  children,
}: {
  user: {
    id: string;
    email: string;
    displayName: string;
    businessName: string;
    role: "FREELANCER" | "OPS";
    kycStatus: string;
    locale: "fr" | "en";
    isSandbox?: boolean;
    isDemoPersona?: boolean;
  };
  currentPath?: string;
  children: React.ReactNode;
}) {
  const pathnameFromHook = usePathname();
  const activePath = pathnameFromHook || currentPath || "/app";
  const router = useRouter();
  const locale = user.locale ?? "fr";
  const isFr = locale === "fr";

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const menuBtnRef = useRef<HTMLButtonElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const drawerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setDrawerOpen(false);
  }, [activePath]);

  useEffect(() => {
    if (!drawerOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusTimer = setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 15);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setDrawerOpen(false);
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
  }, [drawerOpen]);

  const navLinks = [
    {
      href: "/app",
      label: isFr ? "Tableau de bord" : "Dashboard",
      icon: LayoutDashboard,
      isActive: (p: string) => p === "/app",
    },
    {
      href: "/app/sequestres",
      label: "Séquestres",
      icon: Briefcase,
      isActive: (p: string) =>
        p === "/app/sequestres" ||
        (p.startsWith("/app/sequestres/") && !p.startsWith("/app/sequestres/new")),
    },
    {
      href: "/app/clients",
      label: "Clients",
      icon: Users,
      isActive: (p: string) => p.startsWith("/app/clients"),
    },
    {
      href: "/app/invoices",
      label: isFr ? "Factures proforma" : "Proforma Invoices",
      icon: FileText,
      isActive: (p: string) => p.startsWith("/app/invoices"),
    },
    {
      href: "/app/notifications",
      label: "Notifications",
      icon: Bell,
      isActive: (p: string) => p.startsWith("/app/notifications"),
    },
    {
      href: "/app/onboarding",
      label: isFr ? "Profil & KYC" : "Profile & KYC",
      icon: UserCheck,
      isActive: (p: string) => p.startsWith("/app/onboarding"),
    },
    {
      href: "/app/settings",
      label: isFr ? "Paramètres & RGPD" : "Settings & Privacy",
      icon: Settings,
      isActive: (p: string) => p.startsWith("/app/settings"),
    },
  ];

  const handleLogout = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "logout" }),
      });
    } catch {
      // Proceed to login route even on transient network error
    } finally {
      setSigningOut(false);
      router.push("/login");
      router.refresh();
    }
  };

  const kycVerified =
    user.kycStatus === "VERIFIED" || user.kycStatus === "APPROVED";
  const isNewSequestreActive = activePath === "/app/sequestres/new";
  const isOpsActive = activePath.startsWith("/ops");
  const isTestModeSession = Boolean(user.isSandbox || user.isDemoPersona);

  return (
    <div className="min-h-screen flex flex-col bg-[#FFFDF9] text-[#141833]">
      {isTestModeSession && <TestModeWorkspaceBar locale={locale} />}

      <header
        data-shell-chrome="true"
        className="tango-aurora-section text-[#FFFDF9] border-b border-white/10 sticky top-0 z-30 shadow-[0_12px_32px_-16px_rgba(20,24,51,0.5)]"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          {/* Brand & Persona / KYC Status Pill */}
          <div className="flex items-center gap-3.5 min-w-0">
            <Link
              href="/app"
              className="flex items-center shrink-0 group"
              aria-label="Tango Workspace"
            >
              <TangoLogo
                variant="dark"
                size="sm"
                className="transition-transform duration-200 group-hover:scale-[1.02]"
              />
            </Link>

            <Link
              href="/app/onboarding"
              title={`${user.displayName} (${user.businessName || user.email}) · KYC ${user.kycStatus}`}
              className="hidden md:inline-flex items-center gap-2 pl-1.5 pr-3 py-1 bg-white/[0.07] hover:bg-white/[0.13] border border-white/15 rounded-full transition-colors min-w-0"
            >
              <span className="w-6 h-6 rounded-full bg-gradient-to-br from-[#FF5436] to-[#FF9F5A] text-white text-[10px] font-mono font-bold inline-flex items-center justify-center shrink-0 shadow-sm">
                {getInitials(user.displayName || user.businessName)}
              </span>
              <span className="text-xs font-medium text-[#FFFDF9] truncate max-w-[180px]">
                {user.businessName || user.displayName}
              </span>
              <span className="text-white/30" aria-hidden="true">
                ·
              </span>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase text-[#FFB067] shrink-0">
                <span
                  aria-hidden="true"
                  className={`w-1.5 h-1.5 rounded-full ${
                    kycVerified ? "bg-[#10B981]" : "bg-[#FFB067]"
                  }`}
                />
                KYC {user.kycStatus}
              </span>
            </Link>
          </div>

          {/* Quick Actions, Ops Switch, Logout & Mobile Menu Trigger */}
          <div className="flex items-center gap-2 sm:gap-2.5 text-xs font-mono shrink-0">
            <Link
              href="/app/sequestres/new"
              aria-current={isNewSequestreActive ? "page" : undefined}
              className={`tango-btn-press hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-medium transition-all ${
                isNewSequestreActive
                  ? "bg-white text-[#141833] shadow-sm"
                  : "tango-btn-coral"
              }`}
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isFr ? "Nouveau séquestre" : "New séquestre"}</span>
            </Link>

            {user.role === "OPS" && !user.isSandbox && (
              <Link
                href="/ops"
                aria-current={isOpsActive ? "page" : undefined}
                className={`tango-btn-press hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border transition-colors ${
                  isOpsActive
                    ? "bg-[#FFB067] text-[#141833] border-[#FFB067] font-semibold"
                    : "bg-white/10 hover:bg-white/20 text-[#FFB067] border-[#FFB067]/40"
                }`}
              >
                <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Console /ops</span>
              </Link>
            )}

            <Link
              href="/"
              className="text-[#A5AED0] hover:text-white hidden xl:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full hover:bg-white/5 transition-colors"
            >
              <span>{isFr ? "Site public" : "Public site"}</span>
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </Link>

            <button
              type="button"
              data-testid="logout-button"
              disabled={signingOut}
              onClick={handleLogout}
              className="tango-btn-press inline-flex items-center gap-1.5 px-3 py-1.5 border border-white/20 hover:border-white/50 bg-white/[0.04] hover:bg-white/[0.1] text-[#FFFDF9] rounded-full transition-colors disabled:opacity-50"
            >
              <LogOut className="w-3.5 h-3.5 hidden sm:inline" aria-hidden="true" />
              <span>
                {signingOut ? "…" : isFr ? "Déconnexion" : "Sign out"}
              </span>
            </button>

            <button
              ref={menuBtnRef}
              type="button"
              onClick={() => setDrawerOpen((prev) => !prev)}
              aria-expanded={drawerOpen}
              aria-controls="app-mobile-drawer"
              aria-label={
                drawerOpen
                  ? isFr
                    ? "Fermer la navigation de l'espace"
                    : "Close workspace navigation"
                  : isFr
                    ? "Ouvrir la navigation de l'espace"
                    : "Open workspace navigation"
              }
              className="tango-btn-press lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 border border-white/20 hover:border-white/50 text-[#FFFDF9] rounded-full"
            >
              {drawerOpen ? (
                <X className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Menu className="w-4 h-4" aria-hidden="true" />
              )}
              <span className="sr-only sm:not-sr-only">Menu</span>
            </button>
          </div>
        </div>

        {/* Desktop Workspace Navigation Rail */}
        <div className="hidden lg:block border-t border-white/10 bg-[#0F1329]/65 backdrop-blur-md">
          <nav
            aria-label={
              isFr ? "Navigation de l'application" : "Application navigation"
            }
            className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-2"
          >
            <div className="flex items-center gap-1 py-2 overflow-x-auto">
              {navLinks.map((item) => {
                const Icon = item.icon;
                const active = item.isActive(activePath);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`relative inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-mono whitespace-nowrap rounded-full transition-colors ${
                      active
                        ? "text-white font-semibold"
                        : "text-[#A5AED0] hover:text-white hover:bg-white/[0.06]"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="app-nav-pill"
                        aria-hidden="true"
                        className="absolute inset-0 rounded-full bg-white/[0.13] border border-white/15 shadow-sm"
                        transition={{
                          type: "spring",
                          stiffness: 380,
                          damping: 32,
                        }}
                      />
                    )}
                    <Icon
                      className={`relative z-10 w-3.5 h-3.5 ${
                        active ? "text-[#FFB067]" : "text-[#A5AED0]"
                      }`}
                      aria-hidden="true"
                    />
                    <span className="relative z-10">{item.label}</span>
                  </Link>
                );
              })}
            </div>

            <Link
              href="/app/sequestres/new"
              aria-current={isNewSequestreActive ? "page" : undefined}
              className={`text-xs font-mono whitespace-nowrap px-3 py-1 rounded-full transition-colors ${
                isNewSequestreActive
                  ? "text-[#FFB067] font-semibold bg-white/10"
                  : "text-[#FFB067]/90 hover:text-[#FFB067] hover:bg-white/5"
              }`}
            >
              {isFr ? "+ Nouveau séquestre" : "+ New séquestre"}
            </Link>
          </nav>
        </div>
      </header>

      {/* Responsive Mobile Navigation Drawer (<lg) */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden bg-[#141833]/65 backdrop-blur-xs tango-overlay-enter"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setDrawerOpen(false);
            }
          }}
        >
          <div
            id="app-mobile-drawer"
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-label={
              isFr ? "Navigation mobile de l'espace" : "Workspace mobile menu"
            }
            className="tango-drawer-enter-right ml-auto h-full w-full max-w-xs bg-[#141833] text-[#FFFDF9] border-l border-white/15 shadow-2xl flex flex-col justify-between p-5 overflow-y-auto"
          >
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <TangoLogo variant="dark" size="sm" />
                <button
                  ref={closeBtnRef}
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    menuBtnRef.current?.focus();
                  }}
                  aria-label={isFr ? "Fermer le menu" : "Close menu"}
                  className="p-1.5 border border-white/20 hover:border-white rounded-full text-[#FFFDF9]"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              {/* Persona & KYC Card */}
              <div className="p-3.5 bg-white/[0.06] border border-white/15 rounded-2xl space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#FFFDF9] truncate">
                    {user.displayName}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[10px] font-mono uppercase bg-white/10 text-[#FFB067] rounded-full shrink-0">
                    <span
                      aria-hidden="true"
                      className={`w-1.5 h-1.5 rounded-full ${
                        kycVerified ? "bg-[#10B981]" : "bg-[#FFB067]"
                      }`}
                    />
                    KYC {user.kycStatus}
                  </span>
                </div>
                <div className="text-xs font-mono text-[#A5AED0] truncate">
                  {user.businessName || user.email}
                </div>
              </div>

              {/* Quick Create Séquestre CTA */}
              <Link
                href="/app/sequestres/new"
                onClick={() => setDrawerOpen(false)}
                className="tango-btn-coral w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-mono uppercase tracking-wider rounded-full"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>
                  {isFr ? "+ Nouveau séquestre" : "+ New séquestre"}
                </span>
              </Link>

              <nav
                aria-label={
                  isFr ? "Menu mobile de l'application" : "Mobile app navigation"
                }
                className="flex flex-col gap-1"
              >
                {navLinks.map((item) => {
                  const Icon = item.icon;
                  const active = item.isActive(activePath);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      onClick={() => setDrawerOpen(false)}
                      className={`px-3.5 py-2.5 rounded-xl text-xs font-mono flex items-center justify-between transition-colors ${
                        active
                          ? "bg-white/15 text-white font-semibold"
                          : "text-[#A5AED0] hover:text-white hover:bg-white/5"
                      }`}
                    >
                      <span className="inline-flex items-center gap-2.5">
                        <Icon
                          className={`w-4 h-4 ${
                            active ? "text-[#FFB067]" : "text-[#A5AED0]"
                          }`}
                          aria-hidden="true"
                        />
                        <span>{item.label}</span>
                      </span>
                      {active && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#FF5436]" />
                      )}
                    </Link>
                  );
                })}

                {user.role === "OPS" && !user.isSandbox && (
                  <Link
                    href="/ops"
                    aria-current={isOpsActive ? "page" : undefined}
                    onClick={() => setDrawerOpen(false)}
                    className={`mt-1 px-3.5 py-2.5 rounded-xl text-xs font-mono flex items-center justify-between border ${
                      isOpsActive
                        ? "bg-[#FFB067] text-[#141833] border-[#FFB067] font-semibold"
                        : "border-[#FFB067]/40 text-[#FFB067] hover:bg-white/10"
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Shield className="w-4 h-4" aria-hidden="true" />
                      <span>Console /ops</span>
                    </span>
                  </Link>
                )}
              </nav>
            </div>

            <div className="pt-4 border-t border-white/10 space-y-2.5 text-xs font-mono">
              <Link
                href="/"
                onClick={() => setDrawerOpen(false)}
                className="w-full inline-flex items-center justify-between px-3.5 py-2 text-[#A5AED0] hover:text-white rounded-xl hover:bg-white/5"
              >
                <span>{isFr ? "Retour au site public" : "Back to public site"}</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
              <button
                type="button"
                disabled={signingOut}
                onClick={handleLogout}
                className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 border border-white/25 hover:border-white text-[#FFFDF9] rounded-full"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isFr ? "Déconnexion" : "Sign out"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-9 focus:outline-none"
      >
        {children}
      </main>
    </div>
  );
}
