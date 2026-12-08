/** Tonos de estado del kit. Los enums viejos usan los nombres de color de MUI; acá se traducen. */
export type Tono = "ok" | "warn" | "bad" | "info" | "marca" | "neutro";

export const CLASES_TONO: Record<Tono, string> = {
  // *-ink: la tinta del estado ajustada para leerse (AA) sobre su fondo suave.
  ok: "bg-ok-soft text-ok-ink",
  warn: "bg-warn-soft text-warn-ink",
  bad: "bg-bad-soft text-bad-ink",
  info: "bg-info-soft text-info-ink",
  marca: "bg-primary/10 text-primary",
  neutro: "bg-muted text-muted-foreground",
};

const POR_COLOR_MUI: Record<string, Tono> = {
  success: "ok",
  warning: "warn",
  error: "bad",
  info: "info",
  primary: "marca",
  secondary: "marca",
};

export const tonoDeColorMui = (color?: string): Tono => (color && POR_COLOR_MUI[color]) || "neutro";
