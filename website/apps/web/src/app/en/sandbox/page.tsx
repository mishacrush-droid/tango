import React from "react";
import type { Metadata } from "next";
import { PublicShell } from "@/components/PublicShell";
import { SandboxLauncherClient } from "@/components/SandboxLauncherClient";

export const metadata: Metadata = {
  title: "Interactive Sandbox (Test Mode) — Tango Séquestre",
  description:
    "Try Tango Séquestre end-to-end in a private 24-hour isolated Test Mode workspace: milestone agreements, guest client portal, and balanced double-entry ledger.",
};

export default function EnglishSandboxPage() {
  return (
    <PublicShell locale="en" currentPath="/en/sandbox">
      <SandboxLauncherClient locale="en" />
    </PublicShell>
  );
}
