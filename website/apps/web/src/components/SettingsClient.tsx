"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, RotateCcw, ShieldAlert, Trash2 } from "lucide-react";
import {
  ConfirmDialog,
  CopyButton,
  InlineToastBanner,
  useToast,
} from "@/components/ui";

export function SettingsClient({
  user,
}: {
  user: {
    id: string;
    email: string;
    displayName: string;
    businessName: string;
    siret: string;
    address: string;
    locale: "fr" | "en";
    emailNotificationsEnabled: boolean;
    isSandbox?: boolean;
  };
}) {
  const router = useRouter();
  const toast = useToast();
  const [displayName, setDisplayName] = useState(user.displayName);
  const [businessName, setBusinessName] = useState(user.businessName);
  const [siret, setSiret] = useState(user.siret);
  const [address, setAddress] = useState(user.address);
  const [locale, setLocale] = useState<"fr" | "en">(user.locale);
  const [emailNotificationsEnabled, setEmailNotificationsEnabled] = useState(
    user.emailNotificationsEnabled
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [exportPreview, setExportPreview] = useState<string | null>(null);

  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const isFr = locale !== "en";

  const parsedExportStats = useMemo(() => {
    if (!exportPreview) return null;
    try {
      const json = JSON.parse(exportPreview) as Record<string, unknown>;
      return {
        clients: Array.isArray(json.clients) ? json.clients.length : 0,
        sequestres: Array.isArray(json.sequestres) ? json.sequestres.length : 0,
        invoices: Array.isArray(json.draftInvoices)
          ? json.draftInvoices.length
          : 0,
        aiActions: Array.isArray(json.aiActions) ? json.aiActions.length : 0,
      };
    } catch {
      return null;
    }
  }, [exportPreview]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/app/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: displayName.trim(),
          businessName: businessName.trim(),
          siret: siret.trim(),
          address: address.trim(),
          locale,
          emailNotificationsEnabled,
        }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !data.ok) {
        const errMsg =
          data.error ?? "Impossible de sauvegarder vos préférences";
        setError(errMsg);
        toast.error(isFr ? "Échec de sauvegarde" : "Save failed", errMsg);
      } else {
        const msg = isFr
          ? "Préférences et profil enregistrés."
          : "Preferences and profile saved.";
        setMessage(msg);
        toast.success(isFr ? "Préférences mises à jour" : "Settings saved", msg);
        router.refresh();
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : "Erreur réseau";
      setError(errMsg);
      toast.error(isFr ? "Erreur réseau" : "Network error", errMsg);
    } finally {
      setBusy(false);
    }
  };

  const handleExportJson = async () => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/app/settings");
      if (!res.ok) {
        throw new Error(
          isFr
            ? "Impossible de générer l'export JSON RGPD"
            : "Failed to generate GDPR JSON export"
        );
      }
      const text = await res.text();
      setExportPreview(text);
      const blob = new Blob([text], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `tango-data-export-${user.id}.json`;
      a.click();
      URL.revokeObjectURL(url);
      const msg = isFr
        ? "Export JSON complet (RGPD Art. 20) généré et prêt au téléchargement."
        : "Complete GDPR Art. 20 JSON export generated and downloaded.";
      setMessage(msg);
      toast.success(isFr ? "Export JSON généré" : "JSON export ready");
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : "Erreur d'export";
      setError(errMsg);
      toast.error(isFr ? "Erreur d'export" : "Export failed", errMsg);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmResetDemo = async () => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/app/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset_demo" }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(
          data.error ?? "Impossible de réinitialiser l'espace Sandbox"
        );
      }
      setConfirmResetOpen(false);
      const msg =
        data.message ??
        (isFr
          ? "Votre espace Sandbox isolé a été réinitialisé avec succès."
          : "Your isolated Sandbox workspace has been reset.");
      setMessage(msg);
      toast.success(isFr ? "Sandbox réinitialisé" : "Sandbox reset", msg);
      router.refresh();
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : "Erreur réseau";
      setError(errMsg);
      toast.error(isFr ? "Échec de réinitialisation" : "Reset failed", errMsg);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDeleteAccount = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/app/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete_account" }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.error ?? "Impossible de supprimer le compte");
      }
      setConfirmDeleteOpen(false);
      toast.info(
        isFr
          ? "Compte supprimé (Cascade RGPD exécutée)"
          : "Account deleted (GDPR cascade executed)"
      );
      router.push("/login");
      router.refresh();
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : "Erreur réseau";
      setError(errMsg);
      toast.error(isFr ? "Suppression refusée" : "Deletion failed", errMsg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8 max-w-5xl">
      {message && (
        <InlineToastBanner
          tone="success"
          data-testid="settings-success-banner"
          message={message}
          onDismiss={() => setMessage(null)}
        />
      )}

      {error && (
        <InlineToastBanner
          tone="error"
          message={error}
          onDismiss={() => setError(null)}
        />
      )}

      {/* Profile & Preferences */}
      <form
        onSubmit={handleSaveSettings}
        className="bg-white border border-[#1F2440]/20 p-6 md:p-8 rounded-sm space-y-5 shadow-sm"
      >
        <div>
          <span className="font-mono text-xs uppercase tracking-widest text-[#E85D3D]">
            {isFr ? "Préférences Utilisateur" : "User Preferences"}
          </span>
          <h2 className="font-editorial text-2xl mt-1 text-[#1F2440]">
            {isFr
              ? "Profil, Langue & Notifications"
              : "Profile, Language & Notifications"}
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-mono uppercase text-[#6B7290] mb-1">
              {isFr ? "Nom complet" : "Full name"}
            </label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2 border border-[#1F2440]/30 text-sm rounded-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-mono uppercase text-[#6B7290] mb-1">
              {isFr ? "Raison sociale" : "Business name"}
            </label>
            <input
              type="text"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              className="w-full px-3.5 py-2 border border-[#1F2440]/30 text-sm rounded-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-mono uppercase text-[#6B7290] mb-1">
              SIRET
            </label>
            <input
              type="text"
              value={siret}
              onChange={(e) => setSiret(e.target.value)}
              className="w-full px-3.5 py-2 border border-[#1F2440]/30 text-sm font-mono tabular-nums rounded-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-mono uppercase text-[#6B7290] mb-1">
              {isFr ? "Adresse professionnelle" : "Business address"}
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3.5 py-2 border border-[#1F2440]/30 text-sm rounded-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-mono uppercase text-[#6B7290] mb-1">
              {isFr ? "Langue de l'interface" : "Workspace language"}
            </label>
            <select
              data-testid="settings-locale-select"
              value={locale}
              onChange={(e) => setLocale(e.target.value as "fr" | "en")}
              className="w-full px-3.5 py-2 border border-[#1F2440]/30 text-sm bg-white rounded-sm"
            >
              <option value="fr">Français (FR)</option>
              <option value="en">English (EN)</option>
            </select>
          </div>
          <div className="flex items-end pb-2">
            <label className="flex items-center gap-2.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={emailNotificationsEnabled}
                onChange={(e) =>
                  setEmailNotificationsEnabled(e.target.checked)
                }
                className="h-4 w-4 accent-[#E85D3D]"
              />
              <span>
                {isFr
                  ? "Activer les notifications e-mail transactionnelles"
                  : "Enable transactional email notifications"}
              </span>
            </label>
          </div>
        </div>

        <button
          type="submit"
          data-testid="settings-save-btn"
          disabled={busy}
          className="tango-btn-press px-5 py-2.5 bg-[#1F2440] hover:bg-[#E85D3D] disabled:opacity-50 text-white text-xs font-mono uppercase rounded-sm transition-colors"
        >
          {busy
            ? isFr
              ? "Enregistrement..."
              : "Saving..."
            : isFr
              ? "Enregistrer les préférences"
              : "Save preferences"}
        </button>
      </form>

      {/* RGPD Data Export & Demo Reset / Account Deletion */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
        <div className="bg-white border border-[#1F2440]/20 p-6 rounded-sm space-y-4 shadow-sm">
          <div>
            <span className="font-mono text-xs uppercase tracking-widest text-[#E85D3D]">
              {isFr
                ? "Confidentialité & Portabilité RGPD (Art. 20)"
                : "GDPR Data Portability (Art. 20)"}
            </span>
            <h3 className="font-editorial text-2xl mt-1 text-[#1F2440]">
              {isFr
                ? "Export JSON intégral de vos données"
                : "Complete JSON Data Export"}
            </h3>
          </div>
          <p className="text-xs text-[#6B7290] leading-relaxed">
            {isFr
              ? "Génère et télécharge instantanément une archive JSON structurée comprenant votre profil, vos clients, vos séquestres, vos factures brouillon et vos traces d'audit IA (`ai_actions`)."
              : "Generates and downloads a structured JSON archive containing your profile, clients, séquestre agreements, draft invoices, and AI audit traces (`ai_actions`)."}
          </p>

          <button
            type="button"
            data-testid="export-user-json-btn"
            disabled={busy}
            onClick={handleExportJson}
            className="tango-btn-press inline-flex items-center gap-2 px-4 py-2.5 bg-[#1F2440] hover:bg-[#E85D3D] disabled:opacity-50 text-white text-xs font-mono uppercase rounded-sm transition-colors"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {isFr
                ? "Exporter mes données (JSON) →"
                : "Export my data (JSON) →"}
            </span>
          </button>

          {exportPreview && (
            <div className="space-y-2 pt-2 border-t border-[#1F2440]/10">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {parsedExportStats && (
                  <div className="flex flex-wrap gap-1.5 text-[11px] font-mono tabular-nums text-[#6B7290]">
                    <span className="px-2 py-0.5 bg-[#FAF6F0] border border-[#E0D7C9] rounded-sm">
                      Clients: {parsedExportStats.clients}
                    </span>
                    <span className="px-2 py-0.5 bg-[#FAF6F0] border border-[#E0D7C9] rounded-sm">
                      Séquestres: {parsedExportStats.sequestres}
                    </span>
                    <span className="px-2 py-0.5 bg-[#FAF6F0] border border-[#E0D7C9] rounded-sm">
                      Factures: {parsedExportStats.invoices}
                    </span>
                    <span className="px-2 py-0.5 bg-[#FAF6F0] border border-[#E0D7C9] rounded-sm">
                      IA: {parsedExportStats.aiActions}
                    </span>
                  </div>
                )}
                <CopyButton
                  value={exportPreview}
                  size="xs"
                  variant="subtle"
                  locale={locale}
                  label={isFr ? "Copier JSON" : "Copy JSON"}
                />
              </div>

              <pre
                data-testid="export-json-preview"
                className="p-3 bg-[#FAF6F0] border border-[#1F2440]/20 rounded-sm text-[11px] font-mono max-h-52 overflow-auto"
              >
                {exportPreview}
              </pre>
            </div>
          )}
        </div>

        <div className="bg-white border border-[#1F2440]/20 p-6 rounded-sm space-y-4 shadow-sm">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="font-mono text-xs uppercase tracking-widest text-[#E85D3D]">
                {isFr
                  ? "Bac à sable & Droit à l'effacement (Art. 17)"
                  : "Sandbox Reset & GDPR Erasure (Art. 17)"}
              </span>
              <h3 className="font-editorial text-2xl mt-1 text-[#1F2440]">
                {isFr
                  ? "Réinitialisation Démo & Suppression"
                  : "Demo Reset & Account Deletion"}
              </h3>
            </div>
            <ShieldAlert
              className="w-5 h-5 text-[#E85D3D] shrink-0"
              aria-hidden="true"
            />
          </div>
          <p className="text-xs text-[#6B7290] leading-relaxed">
            {user.isSandbox
              ? isFr
                ? "Restaurez l'état initial de votre espace Sandbox isolé, ou exécutez la suppression complète de votre session (RGPD Art. 17)."
                : "Restore your isolated Sandbox workspace to its clean initial projects, or erase your session data permanently (GDPR Art. 17)."
              : isFr
                ? "Exercez votre droit à l'effacement intégral de votre compte et des journaux associés (RGPD Art. 17) avec confirmation de sécurité."
                : "Permanently erase your account and associated records (GDPR Art. 17) with explicit confirmation."}
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            {user.isSandbox && (
              <button
                type="button"
                data-testid="reset-demo-data-btn"
                disabled={busy}
                onClick={() => setConfirmResetOpen(true)}
                className="tango-btn-press inline-flex items-center gap-2 px-4 py-2.5 border border-[#1F2440] hover:bg-[#FAF6F0] disabled:opacity-50 text-[#1F2440] text-xs font-mono uppercase rounded-sm"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {isFr
                    ? "Réinitialiser mon espace Sandbox"
                    : "Reset my Sandbox workspace"}
                </span>
              </button>
            )}
            <button
              type="button"
              data-testid="delete-account-btn"
              disabled={busy}
              onClick={() => setConfirmDeleteOpen(true)}
              className="tango-btn-press inline-flex items-center gap-2 px-4 py-2.5 border border-[#E85D3D] text-[#E85D3D] hover:bg-[#E85D3D] hover:text-white disabled:opacity-50 text-xs font-mono uppercase rounded-sm transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {isFr
                  ? "Supprimer mon compte (Cascade RGPD)"
                  : "Delete my account (GDPR Cascade)"}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Confirmation Dialog: Sandbox Reset */}
      <ConfirmDialog
        open={confirmResetOpen}
        tone="warning"
        busy={busy}
        locale={locale}
        title={
          isFr
            ? "Réinitialiser votre espace Sandbox ?"
            : "Reset your Sandbox workspace?"
        }
        description={
          isFr
            ? "Tous les accords, paiements de test, livrables et proformas créés dans votre espace isolé seront remplacés par les missions types initiales."
            : "All agreements, test payments, deliverables, and proformas created in your isolated workspace will be replaced with the clean sample portfolio."
        }
        consequences={
          isFr
            ? [
                "Affecte uniquement votre session Sandbox privée (aucun impact sur les autres visiteurs).",
                "Réinitialise votre grand livre Mode Test à son équilibre initial.",
              ]
            : [
                "Affects strictly your private Sandbox session (zero impact on other visitors).",
                "Resets your Test Mode double-entry ledger to its clean baseline.",
              ]
        }
        confirmLabel={
          isFr ? "Confirmer la réinitialisation" : "Confirm Sandbox reset"
        }
        onCancel={() => setConfirmResetOpen(false)}
        onConfirm={handleConfirmResetDemo}
      />

      {/* Confirmation Dialog: GDPR Account Deletion */}
      <ConfirmDialog
        open={confirmDeleteOpen}
        tone="danger"
        busy={busy}
        locale={locale}
        title={
          isFr
            ? "Supprimer définitivement ce compte (RGPD Art. 17) ?"
            : "Permanently delete this account (GDPR Art. 17)?"
        }
        description={
          isFr
            ? `Cette action est irréversible pour le compte ${user.email}. Elle purge immédiatement vos données personnelles et met fin à votre session.`
            : `This action is irreversible for ${user.email}. It immediately purges your personal records and terminates your active session.`
        }
        consequences={
          isFr
            ? [
                "Suppression en cascade du profil, des sessions actives et du répertoire clients.",
                "Purge complète des séquestres associés, factures brouillon et traces IA (`ai_actions`).",
              ]
            : [
                "Cascading deletion of profile, active sessions, and client directory.",
                "Complete purge of associated séquestres, draft invoices, and AI logs (`ai_actions`).",
              ]
        }
        confirmLabel={
          isFr ? "Oui, supprimer définitivement" : "Yes, delete permanently"
        }
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={handleConfirmDeleteAccount}
      />
    </div>
  );
}
