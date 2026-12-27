import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ConversacionTablero } from "@/lib/ruteo-tipos";
import { ConversacionesDelTablero } from "./conversaciones";
import type { ConsultaTablero } from "./consulta";

const fila = {
  id: "1", chatwoot_url: null, contacto_nombre: null, asignado_email: null, equipo_nombre: null, paso: null, area: null,
  asignado_en: null, primera_respuesta_en: null, espera_minutos: null, sla_vencido: false, manual: false,
} as unknown as ConversacionTablero;
const ver = (f: Partial<ConversacionTablero>) =>
  renderToStaticMarkup(<ConversacionesDelTablero lectura={{ items: [{ ...fila, ...f }], total: 1, pagina: 1, tamanio: 20 }} consulta={{ filtro: "", q: "", pagina: 1, tamanio: 20 } as unknown as ConsultaTablero} />);

describe("quién escribe, en el tablero", () => {
  it("de una red sin nombre: de dónde es y su usuario", () => {
    const html = ver({ canal_tipo: "INSTAGRAM", contacto_usuario_red: "rita.deco" });
    expect(html).toContain("Cliente de Instagram");
    expect(html).toContain("@rita.deco");
  });

  it("por WhatsApp sigue igual", () => {
    expect(ver({ canal_tipo: "WHATSAPP" })).toContain("Sin nombre");
    expect(ver({ canal_tipo: "WHATSAPP", contacto_nombre: "Ana" })).toContain(">Ana</td>");
  });
});
