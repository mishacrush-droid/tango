import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { ToastProvider } from "@/components/ui/Toast";
import { MotionProvider } from "@/components/ui/MotionPrimitives";
import { DevPreviewBridge } from "@/components/DevPreviewBridge";
import "./globals.css";

const metadataBaseUrl = (() => {
  try {
    return new URL(process.env.APP_URL || "https://usetango.fr");
  } catch {
    return new URL("https://usetango.fr");
  }
})();

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#141833",
  colorScheme: "light",
};

export const metadata: Metadata = {
  metadataBase: metadataBaseUrl,
  title: {
    default:
      "Tango Séquestre — Le système financier des travailleurs indépendants",
    template: "%s | Tango Séquestre",
  },
  description:
    "Sécurisez vos revenus freelances avant le début de la mission grâce au séquestre par jalons construit autour de l'acompte français.",
  applicationName: "Tango Séquestre",
  keywords: [
    "Tango Séquestre",
    "freelance France",
    "acompte 30%",
    "séquestre par jalons",
    "protection paiement freelance",
    "milestone escrow Europe",
  ],
  authors: [{ name: "Tango" }],
  creator: "Tango",
  publisher: "Tango",
  alternates: {
    canonical: "/",
    languages: {
      "fr-FR": "/",
      "en-US": "/en",
    },
  },
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
    shortcut: ["/icon.svg"],
    apple: [{ url: "/icon.svg" }],
  },
  openGraph: {
    type: "website",
    locale: "fr_FR",
    alternateLocale: ["en_US"],
    siteName: "Tango Séquestre",
    title:
      "Tango Séquestre — Le système financier des travailleurs indépendants",
    description:
      "Sécurisez vos revenus freelances avant que le travail ne commence grâce au séquestre par jalons construit autour de l'acompte français.",
  },
  twitter: {
    card: "summary_large_image",
    title:
      "Tango Séquestre — Le système financier des travailleurs indépendants",
    description:
      "Protection de paiement par jalons construite autour de l'acompte français. La confiance se danse à deux.",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const plausibleDomain = process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN?.trim();

  return (
    <html lang="fr">
      <body className="min-h-screen bg-[#FFFDF9] text-[#141833] antialiased selection:bg-[#FF5436]/20 selection:text-[#141833]">
        <a href="#main-content" className="tango-skip-link">
          Aller au contenu principal · Skip to main content
        </a>
        <MotionProvider>
          <ToastProvider>
            {children}
            {process.env.NODE_ENV === "development" ? (
              <DevPreviewBridge />
            ) : null}
          </ToastProvider>
        </MotionProvider>
        {plausibleDomain ? (
          <Script
            defer
            data-domain={plausibleDomain}
            src="https://plausible.io/js/script.js"
            strategy="afterInteractive"
          />
        ) : null}
      </body>
    </html>
  );
}
