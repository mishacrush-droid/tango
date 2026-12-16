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
          navy: "#1F2440",
          ivory: "#FAF6F0",
          coral: "#E85D3D",
          peach: "#F2B880",
          slate: "#6B7290",
          mist: "#A8ADC4",
          beige: "#E0D7C9",
        },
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
