import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Tango Séquestre — Protection de paiement par jalons",
    short_name: "Tango",
    description:
      "Le système financier des travailleurs indépendants. Séquestre par jalons construit autour de l'acompte français.",
    start_url: "/",
    display: "standalone",
    background_color: "#FFFDF9",
    theme_color: "#141833",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
