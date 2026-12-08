// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { Ahora, FilaPersonaTablero, Salud } from "@/lib/ruteo-tipos";
import { AhoraDelTablero } from "./ahora";
import { leerConsultaTablero } from "./consulta";
import { PersonasDelTablero } from "./personas";
import { SaludDelTablero } from "./salud";

afterEach(cleanup);
const consulta = leerConsultaTablero({});
const fila = (email: string): FilaPersonaTablero => ({ usuario_id: "11111111-1111-4111-8111-111111111111", email, abiertas: 3, recibidas: 10, por_paso: { duenio_erp: 7, memoria: 3, enlace: 0 }, respondidas: 9, mediana_primera_respuesta_s: 120, pct_dentro_sla: 80, derivadas_a_respaldo: 1, respuestas_ajenas_dadas: 2, respuestas_ajenas_recibidas: 4, reasignaciones_manuales: 0 });

describe("tablero", () => {
  it("el número abre la lista filtrada", () => {
    const ahora: Ahora = { sin_asignar: { total: 4, mas_antigua_minutos: 40 }, esperando_primera_respuesta: { total: 2, mas_antigua_minutos: 9 }, sla_vencidos: 1, abiertas_por_persona: [] };
    render(<AhoraDelTablero ahora={ahora} consulta={consulta} />);
    expect(screen.getByRole("link", { name: /Sin asignar: 4/ }).getAttribute("href")).toBe("/ruteo/tablero?filtro=sin_asignar");
    expect(screen.getByRole("link", { name: /Esperando respuesta: 2/ }).getAttribute("href")).toBe("/ruteo/tablero?filtro=esperando");
    expect(screen.getByRole("link", { name: /Plazo vencido: 1/ }).getAttribute("href")).toBe("/ruteo/tablero?filtro=sla_vencido");
  });
  it("el AGENTE no ve «sin asignar» ni el buscador de personas, y sólo su fila", () => {
    const ahora: Ahora = { sin_asignar: null, esperando_primera_respuesta: { total: 0, mas_antigua_minutos: null }, sla_vencidos: 0, abiertas_por_persona: [] };
    render(<AhoraDelTablero ahora={ahora} consulta={consulta} />);
    expect(screen.queryByText("Sin asignar")).toBeNull();
    cleanup();
    render(<PersonasDelTablero lectura={{ items: [fila("yo@x.co")], total: 1, pagina: 1, tamanio: 20 }} consulta={consulta} soloUna />);
    expect(screen.queryByRole("search")).toBeNull();
    expect(screen.getAllByRole("row")).toHaveLength(2);
    expect(screen.getByText("yo@x.co")).toBeTruthy();
  });
  it("las respuestas ajenas van en dos columnas: dadas y recibidas", () => {
    render(<PersonasDelTablero lectura={{ items: [fila("a@x.co")], total: 1, pagina: 1, tamanio: 20 }} consulta={consulta} soloUna={false} />);
    expect(screen.getByRole("columnheader", { name: "Respuestas ajenas dadas" })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Respuestas ajenas recibidas" })).toBeTruthy();
    expect(within(screen.getByRole("table")).getByText("80 %")).toBeTruthy();
  });
  it("SIN_ASIGNAR_ESPERANDO sale destacada como alerta y explica que el plazo no las vigila", () => {
    const salud: Salud = { vendedores_sin_persona: null, personas_sin_chatwoot: 0, equipos_vacios: [], fallos_aplicar_24h: 0, sin_asignar: 2, cartera_huerfana: 0, webhook: { registrado: true, ultimo_aviso_en: null }, alertas: [{ codigo: "SIN_ASIGNAR_ALTO", mensaje: "Muchas sin asignar hoy." }, { codigo: "SIN_ASIGNAR_ESPERANDO", mensaje: "2 conversaciones llevan más de 15 minutos sin asignar." }] };
    render(<SaludDelTablero salud={salud} consulta={consulta} />);
    const alerta = screen.getAllByRole("alert")[0];
    expect(alerta.textContent).toContain("2 conversaciones llevan más de 15 minutos");
    expect(alerta.textContent).toContain("no controla");
    expect(within(alerta).getByRole("link").getAttribute("href")).toBe("/ruteo/tablero?filtro=sin_asignar");
  });
});
