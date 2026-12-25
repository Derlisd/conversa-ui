// @vitest-environment jsdom
/** Lo que se ve al guardar desde una pestaña vieja: qué pasó, cómo seguir, y lo escrito todavía en su lugar. */
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ recargarPagina: vi.fn(), accion: vi.fn(), leerSesion: vi.fn() }));
vi.mock("@/lib/bandeja/navegar", () => ({ irA: vi.fn(), recargarPagina: mocks.recargarPagina }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }), redirect: vi.fn() }));
vi.mock("@/lib/sesion", () => ({ leerSesion: mocks.leerSesion }));
vi.mock("./llaves/acciones", () => ({ crearLlaveAction: mocks.accion, revocarLlaveAction: mocks.accion }));
vi.mock("./webhooks/acciones", () => ({ crearWebhookAction: mocks.accion, quitarWebhookAction: mocks.accion }));
vi.mock("./hosts/acciones", () => ({ agregarHostAction: mocks.accion, quitarHostAction: mocks.accion }));
vi.mock("./canales/acciones", () => ({ renovarCredencialesAction: mocks.accion }));
vi.mock("./equipo/acciones", () => ({ invitarPersonaAction: mocks.accion, cambiarRolAction: mocks.accion, quitarPersonaAction: mocks.accion, restablecerContrasenaAction: mocks.accion }));
vi.mock("./costos/acciones", () => ({ guardarTopesAction: mocks.accion, guardarClaveAction: mocks.accion, probarClaveAction: mocks.accion, borrarClaveAction: mocks.accion }));
vi.mock("./seguimientos/acciones", () => ({ guardarConfigAction: mocks.accion, reactivarMotivoAction: mocks.accion, cancelarSeguimientoAction: mocks.accion, registrarMarketingAction: mocks.accion }));
vi.mock("./ruteo/acciones", () => ({ buscarPersonasAction: mocks.accion }));
vi.mock("./ruteo/equipos/acciones", () => ({ crearEquipoAction: mocks.accion, editarEquipoAction: mocks.accion, eliminarEquipoAction: mocks.accion, crearDesdePlantillaAction: mocks.accion }));
vi.mock("./ruteo/ausencias/acciones", () => ({ crearAusenciaAction: mocks.accion, editarAusenciaAction: mocks.accion, eliminarAusenciaAction: mocks.accion }));

import { FormularioIntegracionCrm } from "@/componentes/formulario-integracion-crm";
import type { IntegracionCrm } from "@/lib/integracion-crm";
import type { AtencionPersona, ConfigRuteo, EstadoRuteo } from "@/lib/ruteo-tipos";
import { RenovarCredenciales } from "./canales/renovar";
import { ClaveIa } from "./costos/clave-ia";
import { Topes } from "./costos/topes";
import { InvitarPersona } from "./equipo/invitar";
import { TablaEquipo } from "./equipo/tabla";
import { AgregarHost } from "./hosts/agregar";
import { ListaHosts } from "./hosts/lista";
import { CrearLlave } from "./llaves/crear";
import { TablaLlaves } from "./llaves/tabla";
import { FormularioAtencion } from "./mi-empresa/atencion/formulario";
import { PantallaDeLaPersona } from "./pantalla-de-la-persona";
import { ProveedorPersona } from "./persona";
import { leerConsultaAusencias } from "./ruteo/ausencias/consulta";
import { TablaAusencias } from "./ruteo/ausencias/tabla";
import { FormularioConfig } from "./ruteo/configuracion";
import { leerConsultaEquipos } from "./ruteo/equipos/consulta";
import { TablaEquipos } from "./ruteo/equipos/tabla";
import { SelectorPersona } from "./ruteo/selector-persona";
import { PermisoSinJs } from "./seguimientos/marketing";
import { CrearWebhook } from "./webhooks/crear";

const YO = "e:u";
const RECHAZO = { error: "Cambió la empresa.", recargar: true };
const ID = "11111111-1111-4111-8111-111111111111";
const tocar = (name: string | RegExp) => userEvent.click(screen.getByRole("button", { name }));
const campo = (name: string | RegExp) => screen.getByLabelText<HTMLInputElement>(name);
const conPersona = (pantalla: ReactElement) => render(<ProveedorPersona persona={YO}>{pantalla}</ProveedorPersona>);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.accion.mockResolvedValue(RECHAZO);
  mocks.leerSesion.mockResolvedValue({ tenantId: "e", usuarioId: "u" });
});

async function diceQuePaso() {
  expect(await screen.findByText(/Cambió la empresa\./)).toBeInTheDocument();
  expect(mocks.accion.mock.calls[0][0]).toBe(YO);
  await tocar("Recargar la página");
  expect(mocks.recargarPagina).toHaveBeenCalledOnce();
}

const ruteo = { config: { duenio_erp: true, por_equipo: false, por_nombre: false, nombrar_al_agente: false, memoria_dias: 30, politica_ausencia: "ESPERAR", equipo_defecto_id: null, sla_minutos: null, sla_accion: "AVISAR", tope_abiertas_por_persona: null, exigir_en_linea: false, transicion_hasta: null } as unknown as ConfigRuteo, estado: { activo: false, habilitado_servidor: true, requisitos: { faltan: [] }, webhook: { registrado: true, verificado: true } } as unknown as EstadoRuteo };
const accionDelServidor = () => mocks.accion.bind(null, YO);
const crm = { resumenes: false, captura_leads: false, copiloto: false, transcripcion: false, validador: "OBSERVAR", inactividad_horas: 24, retencion_resumen_meses: 12, retencion_transcripcion_meses: 6, aviso_privacidad: "", capacidades: { conecta: true }, copiloto_estado: "pendiente", uso_ia: { total_usd: 0, por_tipo: { BOT: 0, RESUMEN: 0, TRANSCRIPCION: 0 }, techo_usd: 20, desde: "2026-12-01" }, erp: { vinculado: true, invalida: false } } as IntegracionCrm;

describe("un formulario conserva lo escrito", () => {
  it.each<[string, ReactElement, string | RegExp, string, string | RegExp]>([
    ["una llave", <CrearLlave key="x" />, /^Nombre/, "Caja", "Crear llave"],
    ["un webhook", <CrearWebhook key="x" />, "URL", "https://x.co/h", "Registrar endpoint"],
    ["un host", <AgregarHost key="x" hosts={[]} />, "Host", "cdn.x.co", "Agregar host"],
    ["las credenciales de un canal", <RenovarCredenciales key="x" canalId={ID} claves={["phone_number_id"]} conservables={[]} proveedor="TWILIO_SMS" />, /./, "123", "Reemplazar todas las credenciales"],
    ["una invitación", <InvitarPersona key="x" />, /^Email/, "ana@x.co", "Invitar persona"],
    ["los topes de gasto", <Topes key="x" topes={{ al_agotar: "DERIVAR", puede_extra: true, tope_extra_empresa: null, tope_extra_maximo: null, tope_clave_propia_usd: null } as never} conClavePropia={false} />, /Máximo de respuestas extra/, "50", "Guardar topes"],
    ["la configuración del ruteo", <FormularioConfig key="x" {...ruteo} equipos={[]} guardar={accionDelServidor()} activar={vi.fn()} desactivar={vi.fn()} />, "Plazo (minutos)", "15", "Guardar"],
    ["mi atención", <FormularioAtencion key="x" persona={{ usuario_id: ID, email: "a@x.co", horario: {}, alias_publico: null, visible_para_clientes: true, ausente_hasta: null, con_chatwoot: true } as unknown as AtencionPersona} esAdmin guardar={accionDelServidor()} />, "Nombre que ve el cliente", "Anita", "Guardar"],
    ["la integración con el CRM", <FormularioIntegracionCrm key="x" datos={crm} guardar={accionDelServidor()} />, /Horas de inactividad/, "48", "Guardar cambios"],
  ])("%s", async (_, pantalla, etiqueta, escrito, guardar) => {
    conPersona(pantalla);
    const c = campo(etiqueta);
    await userEvent.clear(c);
    await userEvent.type(c, escrito);
    await tocar(guardar);
    await diceQuePaso();
    expect(c).toBeInTheDocument();
    expect(c).toHaveValue(c.type === "number" ? Number(escrito) : escrito);
  });

  it("una casilla y un selector tampoco vuelven atrás", async () => {
    conPersona(<FormularioConfig {...ruteo} equipos={[{ id: ID, nombre: "Ventas" }]} guardar={accionDelServidor()} activar={vi.fn()} desactivar={vi.fn()} />);
    await userEvent.click(screen.getByRole("checkbox", { name: /Al equipo del área/ }));
    await userEvent.selectOptions(screen.getByLabelText("Equipo por defecto"), ID);
    await tocar("Guardar");
    await diceQuePaso();
    expect(screen.getByRole("checkbox", { name: /Al equipo del área/ })).toBeChecked();
    expect(screen.getByLabelText("Equipo por defecto")).toHaveValue(ID);
  });

  it("el permiso de un contacto", async () => {
    const { container } = conPersona(<PermisoSinJs contactoId={ID} />);
    container.querySelector("details")!.open = true;
    await userEvent.click(screen.getByRole("radio", { name: /Pidió no recibir/ }));
    await userEvent.type(screen.getByRole("textbox", { name: /Nota/ }), "Lo pidió por teléfono");
    await tocar("Registrar");
    await diceQuePaso();
    expect(screen.getByRole("textbox", { name: /Nota/ })).toHaveValue("Lo pidió por teléfono");
    expect(screen.getByRole("radio", { name: /Pidió no recibir/ })).toBeChecked();
  });

  it("un equipo nuevo y una ausencia, en su diálogo", async () => {
    const { unmount } = conPersona(<TablaEquipos lectura={{ items: [], total: 0, pagina: 1, tamanio: 20 } as never} consulta={leerConsultaEquipos({})} personas={[]} />);
    await tocar("Nuevo equipo");
    await userEvent.type(screen.getByRole("textbox", { name: /^Clave/ }), "ventas");
    await tocar("Crear equipo");
    await diceQuePaso();
    expect(screen.getByRole("textbox", { name: /^Clave/ })).toHaveValue("ventas");
    unmount();
    vi.clearAllMocks();
    conPersona(<TablaAusencias lectura={{ items: [], total: 0, pagina: 1, tamanio: 20 } as never} consulta={leerConsultaAusencias({})} personas={null} />);
    await tocar("Cargar mi ausencia");
    await userEvent.type(within(screen.getByRole("dialog")).getByRole("textbox", { name: "Motivo" }), "Vacaciones");
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cargar ausencia" }));
    await diceQuePaso();
    expect(screen.getByRole("textbox", { name: "Motivo" })).toHaveValue("Vacaciones");
  });

  it("la clave de IA no: es un secreto, y se vacía siempre", async () => {
    conPersona(<ClaveIa estado={{ usa_clave_propia: false } as never} />);
    await userEvent.type(campo("Tu clave"), "sk-inventada");
    await tocar("Probar y guardar");
    await diceQuePaso();
    expect(campo("Tu clave")).toHaveValue("");
  });

  it("si se guardó, el formulario se vacía como siempre", async () => {
    mocks.accion.mockResolvedValue({ hecho: "Listo." });
    conPersona(<ClaveIa estado={{ usa_clave_propia: false } as never} />);
    await userEvent.type(campo("Tu clave"), "sk-inventada");
    await tocar("Probar y guardar");
    expect(await screen.findByText("Listo.")).toBeInTheDocument();
    expect(campo("Tu clave")).toHaveValue("");
  });
});

describe("una confirmación lo dice en el diálogo y no deja insistir", () => {
  const consulta = { q: "", rol: "", pagina: 1, tamanio: 20 } as never;
  const persona = { id: ID, email: "ana@x.co", rol: "AGENTE" as const, alta: "", ultimoIngreso: "", bloqueada: false, propia: false };
  it.each<[string, ReactElement, string | RegExp, string | RegExp, unknown[]]>([
    ["revocar una llave", <TablaLlaves key="x" filas={[{ id: ID, nombre: "Caja", prefijo: "c", permisos: "", canales: "", ultimoUso: "", creada: "", revocada: null }]} />, /Revocar la llave/, "Sí, revocar", [YO, ID]],
    ["quitar el último host", <ListaHosts key="x" hosts={[{ id: ID, host: "x.co", creado: "" }]} />, /Quitar el host/, "Sí, quitar", [YO, ID, true]],
    ["cambiar un rol", <TablaEquipo key="x" filas={[persona]} total={1} consulta={consulta} />, /Cambiar el rol/, /Sí, pasar a/, [YO, ID, {}, expect.any(FormData)]],
  ])("%s", async (_, pantalla, abrir, confirmar, args) => {
    conPersona(pantalla);
    await userEvent.click(screen.getAllByRole("button", { name: abrir })[0]);
    await tocar(confirmar);
    expect(await within(screen.getByRole("dialog")).findByText(/Cambió la empresa\./)).toBeInTheDocument();
    expect(mocks.accion).toHaveBeenCalledWith(...args);
    // Mientras termina el envío el botón dice otra cosa.
    expect(await screen.findByRole("button", { name: confirmar })).toBeDisabled();
  });
});

it("buscar personas desde una pestaña vieja no ofrece las de la otra empresa", async () => {
  mocks.accion.mockResolvedValue({ personas: [], ...RECHAZO });
  conPersona(<SelectorPersona name="p" valor="" personas={[{ usuario_id: ID, email: "ana@x.co" }]} total={200} vacio="Elegir…" etiqueta="Persona" />);
  await tocar("Buscar");
  await diceQuePaso();
  expect(screen.getByRole("option", { name: "ana@x.co" })).toBeInTheDocument();
  expect(screen.queryByText("Nadie coincide con esa búsqueda.")).toBeNull();
});

describe("PantallaDeLaPersona", () => {
  it("releer la pantalla no borra un secreto recién mostrado; con otra empresa empieza de nuevo", async () => {
    mocks.accion.mockResolvedValue({ creada: { nombre: "Caja", plaintext: "convk_secreto" } });
    const pantalla = async () => PantallaDeLaPersona({ children: <CrearLlave /> });
    const { rerender } = render(await pantalla());
    await tocar("Crear llave");
    expect(await screen.findByText("convk_secreto")).toBeInTheDocument();
    rerender(await pantalla());
    expect(screen.getByText("convk_secreto")).toBeInTheDocument();
    mocks.leerSesion.mockResolvedValue({ tenantId: "otra", usuarioId: "u" });
    rerender(await pantalla());
    await waitFor(() => expect(screen.queryByText("convk_secreto")).toBeNull());
  });
});
