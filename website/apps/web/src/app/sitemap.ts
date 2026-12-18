import type { MetadataRoute } from "next";

const BILINGUAL_ROUTE_PAIRS: ReadonlyArray<{
  fr: string;
  en: string;
  priority: number;
  changeFrequency: "weekly" | "monthly";
}> = [
  { fr: "/", en: "/en", priority: 1.0, changeFrequency: "weekly" },
  { fr: "/produit", en: "/en/product", priority: 0.9, changeFrequency: "weekly" },
  { fr: "/tarifs", en: "/en/pricing", priority: 0.9, changeFrequency: "weekly" },
  { fr: "/securite", en: "/en/security", priority: 0.85, changeFrequency: "monthly" },
  { fr: "/pilote", en: "/en/pilot", priority: 0.95, changeFrequency: "weekly" },
  { fr: "/faq", en: "/en/faq", priority: 0.8, changeFrequency: "monthly" },
  {
    fr: "/ressources",
    en: "/en/resources",
    priority: 0.8,
    changeFrequency: "monthly",
  },
  { fr: "/login", en: "/en/login", priority: 0.5, changeFrequency: "monthly" },
  {
    fr: "/mentions-legales",
    en: "/en/legal",
    priority: 0.4,
    changeFrequency: "monthly",
  },
  {
    fr: "/cgu",
    en: "/en/terms",
    priority: 0.4,
    changeFrequency: "monthly",
  },
  {
    fr: "/confidentialite",
    en: "/en/privacy",
    priority: 0.4,
    changeFrequency: "monthly",
  },
  {
    fr: "/cookies",
    en: "/en/cookies",
    priority: 0.3,
    changeFrequency: "monthly",
  },
];

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = (process.env.APP_URL || "https://usetango.fr").replace(
    /\/$/,
    ""
  );
  const lastModified = new Date();
  const entries: MetadataRoute.Sitemap = [];

  for (const pair of BILINGUAL_ROUTE_PAIRS) {
    const frUrl = `${baseUrl}${pair.fr === "/" ? "" : pair.fr}`;
    const enUrl = `${baseUrl}${pair.en}`;
    const languages = {
      "fr-FR": frUrl,
      "en-US": enUrl,
    };

    entries.push({
      url: frUrl,
      lastModified,
      changeFrequency: pair.changeFrequency,
      priority: pair.priority,
      alternates: { languages },
    });

    entries.push({
      url: enUrl,
      lastModified,
      changeFrequency: pair.changeFrequency,
      priority: Math.max(0.3, Number((pair.priority - 0.05).toFixed(2))),
      alternates: { languages },
    });
  }

  return entries;
}
