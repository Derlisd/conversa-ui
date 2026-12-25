// @vitest-environment jsdom
/** Lo que se ve cuando la sesión cambió de empresa en otra pestaña: qué pasó y cómo seguir. */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ recargarPagina: vi.fn(), cambiarModoAction: vi.fn(), guardarAjustesAction: vi.fn(), guardarTarjetasAction: vi.fn(), crear: vi.fn(), borrar: vi.fn() }));
vi.mock("@/lib/bandeja/navegar", () => ({ irA: vi.fn(), recargarPagina: mocks.recargarPagina }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("./acciones", () => ({ cambiarModoAction: mocks.cambiarModoAction, guardarAjustesAction: mocks.guardarAjustesAction }));
vi.mock("./panel/acciones", () => ({ guardarTarjetasAction: mocks.guardarTarjetasAction }));
vi.mock("./etiquetas/acciones", () => ({ crearEtiquetaAction: mocks.crear, editarEtiquetaAction: vi.fn(), eliminarEtiquetaAction: mocks.borrar }));

import type { ConfigBandeja } from "@/lib/bandeja/ajustes";
import { leerConsultaEtiquetas } from "./etiquetas/consulta";
import { TablaEtiquetas } from "./etiquetas/tabla";
import { General } from "./general";
import { Tarjetas } from "./panel/tarjetas";
import { ProveedorPersona } from "../persona";

const config: ConfigBandeja = { modo: "CONECTA", visibilidad_agente: "EQUIPO", agente_puede_tomar: true, agente_puede_reasignar: false, agente_puede_devolver: true, resultado_obligatorio: false, ia_activa: true, tarjetas: [] };
const etiquetas = <TablaEtiquetas lectura={{ items: [{ id: "e1", nombre: "Mayorista", color: "#2563eb", usos: 0 }], total: 1, pagina: 1, tamanio: 20 }} consulta={leerConsultaEtiquetas({})} />;
const general = <General config={config} estadoIa={null} />;
const tocar = (rol: string, name: string) => userEvent.click(screen.getByRole(rol, { name }));

beforeEach(() => {
  vi.clearAllMocks();
  for (const f of [mocks.cambiarModoAction, mocks.guardarAjustesAction, mocks.guardarTarjetasAction, mocks.crear, mocks.borrar]) f.mockResolvedValue({ error: "Cambió la empresa.", recargar: true });
});

it.each([
  ["el modo", general, mocks.cambiarModoAction, async () => (await tocar("button", "Volver a atender en Chatwoot"), await tocar("button", "Volver a Chatwoot"))],
  ["los permisos", general, mocks.guardarAjustesAction, async () => (await tocar("switch", "Reasignar conversaciones"), await tocar("button", "Guardar cambios"))],
  ["la IA", general, mocks.guardarAjustesAction, () => tocar("switch", "Preparar resumen y borrador de respuesta")],
  ["el panel", <Tarjetas key="t" tarjetas={[{ clave: "cliente", activa: true }]} />, mocks.guardarTarjetasAction, async () => (await tocar("switch", "Mostrar Cliente"), await tocar("button", "Guardar"))],
  ["un alta", etiquetas, mocks.crear, async () => (await tocar("button", "Nueva etiqueta"), await userEvent.type(screen.getByRole("textbox", { name: /Nombre/ }), "VIP"), await tocar("button", "Crear etiqueta"))],
  ["un borrado", etiquetas, mocks.borrar, async () => (await userEvent.click(screen.getAllByRole("button", { name: "Eliminar Mayorista" })[0]), await tocar("button", "Eliminar la etiqueta"))],
])("%s: manda para quién es la pantalla, dice qué pasó y ofrece recargar", async (_, pantalla, accion, guardar) => {
  render(<ProveedorPersona persona="e:u">{pantalla}</ProveedorPersona>);
  await guardar();
  expect(await screen.findByText(/Cambió la empresa\./)).toBeInTheDocument();
  expect(accion.mock.calls[0][0]).toBe("e:u");
  await tocar("button", "Recargar la página");
  expect(mocks.recargarPagina).toHaveBeenCalledOnce();
});
