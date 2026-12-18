import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/**/*.{js,ts,jsx,tsx,mdx}",
    "../../packages/ui/src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        tango: {
          midnight: "#141833",
          navy: "#1B2147",
          pearl: "#FFFDF9",
          ivory: "#FFFDF9",
          cream: "#FFF6ED",
          coral: "#FF5436",
          apricot: "#FF9F5A",
          peach: "#FFB067",
          iris: "#635BFF",
          mint: "#10B981",
          slate: "#5E6687",
          mist: "#A5AED0",
          beige: "#EFE7DA",
        },
      },
      borderRadius: {
        bento: "1.125rem",
      },
      opacity: {
        "6": "0.06",
        "7": "0.07",
        "8": "0.08",
        "12": "0.12",
        "13": "0.13",
        "14": "0.14",
        "16": "0.16",
        "18": "0.18",
        "22": "0.22",
        "28": "0.28",
        "32": "0.32",
        "35": "0.35",
        "38": "0.38",
        "45": "0.45",
        "55": "0.55",
        "65": "0.65",
        "85": "0.85",
        "88": "0.88",
        "92": "0.92",
        "94": "0.94",
      },
      boxShadow: {
        bento:
          "0 1px 2px rgba(20, 24, 51, 0.04), 0 14px 34px -14px rgba(20, 24, 51, 0.09)",
        "bento-hover":
          "0 4px 12px rgba(20, 24, 51, 0.06), 0 22px 44px -14px rgba(99, 91, 255, 0.16)",
        aurora:
          "0 20px 48px -16px rgba(16, 19, 43, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.1)",
        "glow-coral": "0 10px 26px -6px rgba(255, 84, 54, 0.42)",
        "glow-mint": "0 10px 26px -6px rgba(16, 185, 129, 0.36)",
      },
      fontFamily: {
        serif: ["Oranienbaum", "Georgia", "Cambria", "Times New Roman", "serif"],
        sans: [
          "Liter",
          "Inter",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "sans-serif",
        ],
        mono: ["JetBrains Mono", "ui-monospace", "SFMono-Regular", "monospace"],
      },
    },
  },
  plugins: [],
};

export default config;
