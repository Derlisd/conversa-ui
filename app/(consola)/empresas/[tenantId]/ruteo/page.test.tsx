import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ leerEmpresa: vi.fn(), leerRuteo: vi.fn() }));
vi.mock("next/navigation", () => ({ unstable_rethrow: () => {}, redirect: vi.fn(), notFound: vi.fn() }));
vi.mock("@/lib/operador", () => ({ leerEmpresa: mocks.leerEmpresa, leerRuteoDeEmpresa: mocks.leerRuteo }));

import RuteoDeEmpresa from "./page";

const T = "11111111-1111-4111-8111-111111111111";
const RUTEO = {
  config: { activo: true, duenio_erp: true, por_equipo: false, por_nombre: true, nombrar_al_agente: false, memoria_dias: 30, politica_ausencia: "ESPERAR", equipo_defecto_id: null, sla_minutos: 15, sla_accion: "AVISAR", tope_abiertas_por_persona: null, bandeja_por_vendedor: false, exigir_en_linea: false, transicion_hasta: null },
  requisitos: { ok: true, faltan: [] },
  webhook: { registrado: true, verificado: true },
  salud: { vendedores_sin_persona: 4, personas_sin_chatwoot: 1, equipos_vacios: [], fallos_aplicar_24h: 0, sin_asignar: 2, cartera_huerfana: 0, webhook: { registrado: true, ultimo_aviso_en: null } },
  alertas: [{ codigo: "SIN_ASIGNAR_ESPERANDO", mensaje: "1 conversación lleva 20 min sin asignar", datos: {} }],
  contadores_hoy: { dia: "2026-12-08", decisiones_por_paso: { duenio_erp: 3, sin_asignar: 1 }, fallos_aplicar: 0, sla_avisos: 0, sla_reasignaciones: 0, respuestas_ajenas: 1, duenio_tardio: 0 },
};
const render = async () => renderToStaticMarkup(await RuteoDeEmpresa({ params: Promise.resolve({ tenantId: T }) }));

beforeEach(() => {
  mocks.leerEmpresa.mockResolvedValue({ id: T, nombre: "Kiosco Demo", slug: "kiosco-demo", ruc: null });
  mocks.leerRuteo.mockResolvedValue(RUTEO);
});

describe("pestaña Derivación a vendedores de la empresa", () => {
  it("muestra el estado, la salud y las alertas", async () => {
    const html = await render();
    expect(html).toContain("Kiosco Demo");
    expect(html).toMatch(/aria-current="page"[^>]*>Derivación a vendedores</);
    expect(html).toContain("está activa");
    expect(html).toContain("1 conversación lleva 20 min sin asignar");
    expect(html).toContain("Nunca");
  });
  it("apagada y sin requisitos dice qué falta", async () => {
    mocks.leerRuteo.mockResolvedValue({ ...RUTEO, alertas: [], config: { ...RUTEO.config, activo: false }, requisitos: { ok: false, faltan: ["webhook_cuenta"] } });
    const html = await render();
    expect(html).toContain("está apagada");
    expect(html).toContain("Falta registrar el aviso");
  });
});
