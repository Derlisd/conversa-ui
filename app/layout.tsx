import type { Metadata } from "next";
import { Chivo, Archivo, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";

const display = Chivo({
  variable: "--fuente-display",
  subsets: ["latin"],
  display: "swap",
});

const cuerpo = Archivo({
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
  title: "Conversa — Consola del operador",
  description: "Consola del operador de Conversa",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      className={`${display.variable} ${cuerpo.variable} ${datos.variable}`}
    >
      <body>{children}</body>
    </html>
  );
}
