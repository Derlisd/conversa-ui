import { nombreDeTipo } from "@/lib/alertas";
import estilos from "./chip-canal.module.css";

const ABREVIATURA: Record<string, string> = { WHATSAPP: "WA", SMS: "SMS", EMAIL: "EMAIL", WEBHOOK: "HOOK" };

/**
 * El chip de un canal. Un canal que falla se dibuja ROTO y lo dice sin depender del color ("! " y
 * "(fallando)" para el lector de pantalla). Es el único lugar donde existe ese lenguaje: "Hoy" y la
 * pantalla de canales lo usan los dos, así la alerta y su destino hablan igual.
 */
export function ChipCanal({ tipo, fallando }: { tipo: string; fallando: boolean }) {
  return (
    <span
      className={`${estilos.ch} ${fallando ? estilos.roto : estilos.vivo}`}
      title={`${nombreDeTipo(tipo)}${fallando ? ": fallando en las últimas 24 h" : ""}`}
    >
      {fallando ? "! " : ""}
      {ABREVIATURA[tipo] ?? tipo}
      <span className={estilos.soloLector}>{fallando ? " (fallando)" : ""}</span>
    </span>
  );
}
