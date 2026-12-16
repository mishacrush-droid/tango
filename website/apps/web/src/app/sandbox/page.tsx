import React from "react";
import type { Metadata } from "next";
import { PublicShell } from "@/components/PublicShell";
import { SandboxLauncherClient } from "@/components/SandboxLauncherClient";

export const metadata: Metadata = {
  title: "Sandbox Interactif (Mode Test) — Tango Séquestre",
  description:
    "Testez Tango Séquestre en conditions réelles dans un espace Mode Test privé et isolé pendant 24h : création d'accord, portail client invité et grand livre.",
};

export default function SandboxPage() {
  return (
    <PublicShell locale="fr" currentPath="/sandbox">
      <SandboxLauncherClient locale="fr" />
    </PublicShell>
  );
}
