/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ["class"],
  content: [
    "./app/**/*.{js,ts,jsx,tsx}",
    "./pages/**/*.{js,ts,jsx,tsx}",
    "./components/**/*.{js,ts,jsx,tsx}",
    "./lib/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        inter: [
          "Instrument Sans","var(--font-inter)",
          "system-ui",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "Roboto",
          "sans-serif",
        ],
        "source-code": [
          "JetBrains Mono","var(--font-source-code)",
          "ui-monospace",
          "SFMono-Regular",
          "Menlo",
          "Monaco",
          "Consolas",
          "monospace",
        ],
      },
      colors: {
        gray:{50:"#F5F2EB",100:"#EFECE4",200:"#E3DED2",300:"#CFC8B8",400:"#A39C90",500:"#7A7468",600:"#554F45",700:"#3A372F",800:"#211F1C",900:"#1A1917",950:"#111110"},
        orange:{50:"#FDF0EC",100:"#FBE0D6",200:"#F6BBA6",300:"#F08B6D",400:"#E86A4A",500:"#D94126",600:"#BE351D",700:"#9C2B17",800:"#7A2212",900:"#57180C",950:"#380E06"},
        indigo:{50:"#FDF0EC",100:"#FBE0D6",200:"#F6BBA6",300:"#F08B6D",400:"#E86A4A",500:"#D94126",600:"#BE351D",700:"#9C2B17",800:"#7A2212",900:"#57180C",950:"#380E06"},
        red:{50:"#FDF0EC",100:"#FBE0D6",200:"#F6BBA6",300:"#F08B6D",400:"#E86A4A",500:"#D93829",600:"#BE2E1F",700:"#9C2417",800:"#7A1C12",900:"#57140C",950:"#380C06"},
        violet:{400:"#E86A4A",500:"#D94126",600:"#BE351D"},
        purple:{400:"#E86A4A",500:"#D94126",600:"#BE351D"},
        blue:{300:"#CFC8B8",400:"#A39C90",500:"#7A7468",600:"#554F45"},

        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      animation: {
        "fade-in-up": "fadeInUp 0.3s ease-out forwards",
        spotlight: "spotlight 1.6s ease 0s 1 forwards",
      },
      keyframes: {
        fadeInUp: {
          "0%": { opacity: "0", transform: "translateY(10px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        spotlight: {
          "0%": { opacity: "0.35", transform: "translate(-72%, -62%) scale(0.5)" },
          "100%": { opacity: "1", transform: "translate(-50%, -40%) scale(1)" },
        },
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};
