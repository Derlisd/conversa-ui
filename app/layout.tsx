import type { Metadata } from "next";
import { Geist, IBM_Plex_Mono, Space_Grotesk } from "next/font/google";
import { UiNueva } from "@/components/ui";
import "./globals.css";

/* Las mismas tres familias del ERP (display, cuerpo, datos). Los nombres de variable son los de siempre: los lee `app/globals.css`. */
const display = Space_Grotesk({
  variable: "--fuente-display",
  subsets: ["latin"],
  display: "swap",
});

const cuerpo = Geist({
  variable: "--fuente-cuerpo",
  subsets: ["latin"],
  display: "swap",
});

const datos = IBM_Plex_Mono({
  variable: "--fuente-datos",
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Novasis Conecta — Consola del operador",
  description: "Consola del operador de Novasis Conecta",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      className={`${display.variable} ${cuerpo.variable} ${datos.variable}`}
    >
      <body>
        {/* El reset y el portal del kit (menús, diálogos y tooltips) valen para toda la aplicación. */}
        <UiNueva>{children}</UiNueva>
      </body>
    </html>
  );
}
