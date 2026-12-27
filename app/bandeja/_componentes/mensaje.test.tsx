// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { crearNombres } from "@/lib/bandeja/nombres";
import type { MensajeHilo } from "@/lib/bandeja/tipos";
import { Mensaje } from "./mensaje";

const msj = (extra: Partial<MensajeHilo>): MensajeHilo => ({
  clase: "mensaje",
  id: "m",
  conversacion_id: "c",
  fecha: "2026-12-01T10:00:00.000Z",
  direccion: "ENTRANTE",
  tipo: "TEXTO",
  texto: "Hola",
  transcripcion: null,
  adjunto: null,
  ubicacion: null,
  estado: "ENTREGADO",
  error_legible: null,
  plantilla: false,
  autor: { tipo: "cliente" },
  ...extra,
});
const montar = (extra: Partial<MensajeHilo>) =>
  render(<Mensaje item={msj(extra)} yo="yo" nombres={crearNombres()} version={0} onReintentar={vi.fn()} onVencido={vi.fn()} />);

describe("lo que pasa en Instagram y Messenger", () => {
  it("un mensaje borrado lo dice y no muestra nada del contenido", () => {
    montar({ texto: null, borrado_en: "2026-12-01T11:00:00.000Z" });
    expect(screen.getByText("La persona borró este mensaje")).toBeInTheDocument();
    expect(screen.queryByText(/no se puede mostrar/)).toBeNull();
  });

  it("uno editado dice «Editado»", () => {
    montar({ editado_en: "2026-12-01T11:00:00.000Z" });
    expect(screen.getByText("Hola")).toBeInTheDocument();
    expect(screen.getByText("Editado")).toBeInTheDocument();
  });

  it.each([
    ["INSTAGRAM", "Desde Instagram"],
    ["FACEBOOK", "Desde Facebook"],
  ] as const)("lo que se escribió en la app de %s dice «%s»", (origen_externo, texto) => {
    montar({ direccion: "SALIENTE", autor: { tipo: "persona" }, origen_externo });
    expect(screen.getByText(texto)).toBeInTheDocument();
  });

  it("sin esos datos no dice nada de más", () => {
    montar({ direccion: "SALIENTE", autor: { tipo: "bot" } });
    expect(screen.queryByText(/Editado|Desde|borró/)).toBeNull();
  });
});
