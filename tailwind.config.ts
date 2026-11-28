import type { Config } from "tailwindcss";

export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-kantumruy)", "system-ui", "sans-serif"],
      },
      colors: {
        // ពណ៌ម៉ាក: បៃតងស្លឹកជី
        brand: {
          50: "#effaf6",
          100: "#d8f2e7",
          200: "#b3e4d1",
          300: "#80cfb4",
          400: "#4cb393",
          500: "#2a9778",
          600: "#1c7a61",
          700: "#186250",
          800: "#164e41",
          900: "#134037",
        },
      },
    },
  },
  plugins: [],
} satisfies Config;
