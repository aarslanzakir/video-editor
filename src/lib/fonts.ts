import {
  Inter,
  Poppins,
  Montserrat,
  Bebas_Neue,
  Anton,
  Playfair_Display,
  Great_Vibes,
  Noto_Nastaliq_Urdu,
  Cinzel,
  Oswald,
  Pacifico,
  Amiri,
} from "next/font/google";

// next/font self-hosts these files at build time, so they work offline afterwards.
const inter = Inter({ subsets: ["latin"], variable: "--f-inter", display: "swap" });
const poppins = Poppins({ subsets: ["latin"], weight: ["400", "600", "800"], variable: "--f-poppins" });
const montserrat = Montserrat({ subsets: ["latin"], variable: "--f-montserrat" });
const bebas = Bebas_Neue({ subsets: ["latin"], weight: "400", variable: "--f-bebas" });
const anton = Anton({ subsets: ["latin"], weight: "400", variable: "--f-anton" });
const playfair = Playfair_Display({ subsets: ["latin"], variable: "--f-playfair" });
const greatVibes = Great_Vibes({ subsets: ["latin"], weight: "400", variable: "--f-greatvibes" });
const nastaliq = Noto_Nastaliq_Urdu({ subsets: ["arabic"], weight: ["400", "700"], variable: "--f-nastaliq" });
const cinzel = Cinzel({ subsets: ["latin"], variable: "--f-cinzel" });
const oswald = Oswald({ subsets: ["latin"], variable: "--f-oswald" });
const pacifico = Pacifico({ subsets: ["latin"], weight: "400", variable: "--f-pacifico" });
const amiri = Amiri({ subsets: ["arabic", "latin"], weight: ["400", "700"], variable: "--f-amiri" });

const all = [inter, poppins, montserrat, bebas, anton, playfair, greatVibes, nastaliq, cinzel, oswald, pacifico, amiri];

export const fontVariables = all.map((f) => f.variable).join(" ");

export const FONT_FAMILIES: Record<string, string> = {
  inter: inter.style.fontFamily,
  poppins: poppins.style.fontFamily,
  montserrat: montserrat.style.fontFamily,
  bebas: bebas.style.fontFamily,
  anton: anton.style.fontFamily,
  playfair: playfair.style.fontFamily,
  greatvibes: greatVibes.style.fontFamily,
  nastaliq: nastaliq.style.fontFamily,
  cinzel: cinzel.style.fontFamily,
  oswald: oswald.style.fontFamily,
  pacifico: pacifico.style.fontFamily,
  amiri: amiri.style.fontFamily,
};
