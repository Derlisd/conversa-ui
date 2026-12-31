/**
 * Ninguna acción del panel guarda desde una pantalla dibujada para otra empresa u otra persona. Recorre los archivos de `app/(panel)`,
 * importa cada `"use server"` y EJECUTA todo lo que exporta: una acción nueva que no llame a `exigirPersona` pone esto en rojo sola.
 */
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import ts from "typescript";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ apiFetch: vi.fn(), leerSesion: vi.fn(), revalidatePath: vi.fn(), headers: new Headers() }));
vi.mock("@/lib/api", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/api")>()), apiFetch: mocks.apiFetch }));
vi.mock("@/lib/sesion", () => ({ leerSesion: mocks.leerSesion }));
vi.mock("next/headers", () => ({ headers: async () => mocks.headers }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  redirect: (d: string) => {
    throw new Error(`REDIRECT ${d}`);
  },
}));

type Accion = (...args: unknown[]) => Promise<{ error?: string; recargar?: boolean } | undefined>;

const PANEL = join(process.cwd(), "app/(panel)");
const YO = "e:u";
const ID = "11111111-1111-4111-8111-111111111111";
const OTRO = "22222222-2222-4222-8222-222222222222";

const form = (campos: Record<string, string | string[]> = {}) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) for (const x of [v].flat()) f.append(k, x);
  return f;
};

const archivos = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? archivos(join(dir, e.name)) : /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []));

/** Dónde dice `"use server"`: al principio del archivo o adentro de una función. Se mira el árbol, no el texto: un comentario no cuenta. */
function directivas(ruta: string): { archivo: boolean; funciones: number } {
  const fuente = ts.createSourceFile(ruta, readFileSync(ruta, "utf8"), ts.ScriptTarget.Latest, true, ruta.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const empieza = (sentencias: ts.NodeArray<ts.Statement>) => {
    for (const s of sentencias) {
      if (!ts.isExpressionStatement(s) || !ts.isStringLiteral(s.expression)) return false;
      if (s.expression.text === "use server") return true;
    }
    return false;
  };
  let funciones = 0;
  const visitar = (n: ts.Node) => {
    if (ts.isBlock(n) && ts.isFunctionLike(n.parent) && empieza(n.statements)) funciones++;
    ts.forEachChild(n, visitar);
  };
  visitar(fuente);
  return { archivo: empieza(fuente.statements), funciones };
}

const delPanel = archivos(PANEL);
const deAcciones = delPanel.filter((r) => directivas(r).archivo);
const acciones: [string, Accion][] = [];
for (const ruta of deAcciones) {
  const modulo = (await import(/* @vite-ignore */ ruta)) as Record<string, Accion>;
  for (const [nombre, f] of Object.entries(modulo)) acciones.push([`${relative(PANEL, ruta).replace(/\/?acciones\.ts$/, "")} › ${nombre}`, f]);
}

const conArchivo = () => {
  const f = new FormData();
  f.set("archivo", new File(["x"], "x.txt"));
  return f;
};
const ETIQUETA = { nombre: "x", color: "#2563eb" };
const RESPUESTA = { atajo: "x", titulo: "x", texto: "x", equipo_id: null };
const RESULTADO = { nombre: "x", orden: 1 };
const VISTA = { nombre: "x", filtros: {}, orden_lista: "recientes", equipo_id: null };
const CONFIG_RUTEO = form({ memoria_dias: "30", politica_ausencia: "ESPERAR", sla_accion: "AVISAR" });
const AUSENCIA = form({ desde: "2026-12-01", hasta: "2026-12-02" });

/** Un pedido que sí se guarda: lo que va después de la persona y lo que le llega a la API. */
const VALIDOS: Record<string, [args: unknown[], metodo: string | undefined, ruta: string]> = {
  "ajustes-bandeja › guardarAjustesAction": [[{ ia_activa: true }], "PATCH", "/bandeja/ajustes"],
  "ajustes-bandeja › cambiarModoAction": [["CONECTA"], "PATCH", "/bandeja/ajustes"],
  "ajustes-bandeja/panel › guardarTarjetasAction": [[[], []], "PATCH", "/bandeja/ajustes"],
  "ajustes-bandeja/etapas › crearEtapaAction": [[ETIQUETA], "POST", "/bandeja/etapas"],
  "ajustes-bandeja/etapas › editarEtapaAction": [[ID, ETIQUETA], "PATCH", `/bandeja/etapas/${ID}`],
  "ajustes-bandeja/etapas › ordenarEtapasAction": [[[ID, OTRO]], "PUT", "/bandeja/etapas/orden"],
  "ajustes-bandeja/etapas › eliminarEtapaAction": [[ID, OTRO], "DELETE", `/bandeja/etapas/${ID}?mover_a=${OTRO}`],
  "ajustes-bandeja/etiquetas › crearEtiquetaAction": [[ETIQUETA], "POST", "/bandeja/etiquetas"],
  "ajustes-bandeja/etiquetas › editarEtiquetaAction": [[ID, ETIQUETA], "PATCH", `/bandeja/etiquetas/${ID}`],
  "ajustes-bandeja/etiquetas › eliminarEtiquetaAction": [[ID], "DELETE", `/bandeja/etiquetas/${ID}`],
  "ajustes-bandeja/respuestas › crearRespuestaAction": [[RESPUESTA], "POST", "/bandeja/respuestas"],
  "ajustes-bandeja/respuestas › editarRespuestaAction": [[ID, RESPUESTA], "PATCH", `/bandeja/respuestas/${ID}`],
  "ajustes-bandeja/respuestas › eliminarRespuestaAction": [[ID], "DELETE", `/bandeja/respuestas/${ID}`],
  "ajustes-bandeja/resultados › crearResultadoAction": [[RESULTADO], "POST", "/bandeja/resultados"],
  "ajustes-bandeja/resultados › editarResultadoAction": [[ID, RESULTADO], "PATCH", `/bandeja/resultados/${ID}`],
  "ajustes-bandeja/resultados › eliminarResultadoAction": [[ID], "DELETE", `/bandeja/resultados/${ID}`],
  "ajustes-bandeja/vistas › crearVistaAction": [[VISTA], "POST", "/bandeja/vistas"],
  "ajustes-bandeja/vistas › editarVistaAction": [[ID, VISTA], "PATCH", `/bandeja/vistas/${ID}`],
  "ajustes-bandeja/vistas › eliminarVistaAction": [[ID], "DELETE", `/bandeja/vistas/${ID}`],
  "borrados › confirmarBorradoAction": [[ID], "POST", `/mi-empresa/borrados/${ID}/confirmar`],
  "borrados › rechazarBorradoAction": [[ID, "OTRO"], "POST", `/mi-empresa/borrados/${ID}/rechazar`],
  "borrados › verAlcanceAction": [[ID], undefined, `/mi-empresa/borrados/${ID}`],
  "bot › guardarBotAction": [[{}, form({ activo: "on" })], "PUT", "/panel/bot"],
  "bot › probarBotAction": [[form({}), [{ de: "cliente", texto: "hola" }]], "POST", "/panel/bot/probar"],
  "bot/avisos- › guardarAvisosBotAction": [[{}, form({ por_email: "si", emails: "a@prueba.example" })], "PUT", "/panel/bot/avisos"],
  "bot/avisos- › probarAvisosBotAction": [[], "POST", "/panel/bot/avisos/prueba"],
  "bot/aprender › analizarAction": [[], "POST", "/panel/bot/aprender/analizar"],
  "bot/aprender › agregarAlBotAction": [[ID, { tipo: "DATO", pregunta: "x", respuesta: "y" }], "POST", `/panel/bot/aprender/${ID}/aceptar`],
  "bot/aprender › actualizarRespuestaAction": [[ID, "x"], "POST", `/panel/bot/aprender/${ID}/actualizar`],
  "bot/aprender › mantenerRespuestaAction": [[ID], "POST", `/panel/bot/aprender/${ID}/mantener`],
  "bot/aprender › revisarCadaSemanaAction": [[ID, true], "PATCH", `/panel/bot/aprender/fuentes/${ID}`],
  "bot/aprender › agregarVariasAction": [[[ID]], "POST", "/panel/bot/aprender/aceptar-varios"],
  "bot/aprender › leerPaginaAction": [["www.x.com"], "POST", "/panel/bot/aprender/fuentes/web"],
  "bot/aprender › leerTextoAction": [["hola"], "POST", "/panel/bot/aprender/fuentes/texto"],
  "bot/aprender › leerArchivoAction": [[conArchivo()], "POST", "/panel/bot/aprender/fuentes/archivo"],
  "bot/aprender › releerMaterialAction": [[ID], "POST", `/panel/bot/aprender/fuentes/${ID}/releer`],
  "bot/aprender › quitarMaterialAction": [[ID], "DELETE", `/panel/bot/aprender/fuentes/${ID}`],
  "bot/aprender › descartarTemaAction": [[ID], "POST", `/panel/bot/aprender/${ID}/descartar`],
  "bot/aprender › recuperarTemaAction": [[ID], "POST", `/panel/bot/aprender/${ID}/recuperar`],
  "bot/guia › activarGuiaDeVentaAction": [[true], "PATCH", "/panel/bot/guia"],
  "bot/guia › guardarAjustesDeGuiaAction": [[{ max_opciones: 3, preguntar_antes: true, max_preguntas: 2 }], "PATCH", "/panel/bot/guia"],
  "bot/guia › activarCategoriaAction": [["general", true], "PATCH", "/panel/bot/guia/general"],
  "bot/guia › guardarGuiaAction": [["general", { preguntas: [], priorizar: "RELEVANCIA", consejo: null }], "PATCH", "/panel/bot/guia/general"],
  "bot/guia › aceptarSugerenciaAction": [["general"], "POST", "/panel/bot/guia/general/aceptar"],
  "bot/guia › descartarSugerenciaAction": [["general"], "DELETE", "/panel/bot/guia/general/sugerida"],
  "bot/guia › sugerirGuiaAction": [[], "POST", "/panel/bot/guia/sugerir"],
  "canales/conectar-whatsapp › buscarNumerosAction": [[{ access_token: "x", app_secret: "y" }], "POST", "/mi-empresa/canales/whatsapp/numeros"],
  "canales/conectar-whatsapp › conectarNumeroAction": [[{ access_token: "x", app_secret: "y", waba_id: "1", phone_number_id: "2" }], "POST", "/mi-empresa/canales/whatsapp"],
  "canales › renovarCredencialesAction": [[ID, {}, form({ cred_access_token: "x" })], "PATCH", `/mi-empresa/canales/${ID}/credenciales`],
  "costos › guardarTopesAction": [[{}, form({ al_agotar: "DERIVAR" })], "PUT", "/panel/costos/topes"],
  "costos › guardarClaveAction": [[{}, form({ clave: "sk-x" })], "PUT", "/panel/costos/clave-ia"],
  "costos › probarClaveAction": [[{}, form()], "POST", "/panel/costos/clave-ia/probar"],
  "costos › borrarClaveAction": [[{}, form()], "DELETE", "/panel/costos/clave-ia"],
  "equipo › invitarPersonaAction": [[{}, form({ email: "a@b.co", rol: "AGENTE" })], "POST", "/mi-empresa/personas"],
  "equipo › cambiarRolAction": [[ID, {}, form({ rol: "ADMIN" })], "PATCH", `/mi-empresa/personas/${ID}`],
  "equipo › quitarPersonaAction": [[ID, {}, form()], "DELETE", `/mi-empresa/personas/${ID}`],
  "equipo › restablecerContrasenaAction": [[ID], "POST", `/mi-empresa/personas/${ID}/contrasena`],
  "hosts › agregarHostAction": [[{}, form({ host: "cdn.x.co" })], "POST", "/hosts-permitidos"],
  "hosts › quitarHostAction": [[ID, true, {}, form()], "DELETE", `/hosts-permitidos/${ID}?confirmo_apertura=true`],
  "integracion-crm › guardarIntegracionCrmAction": [[{}, form({ validador: "APAGADO", inactividad_horas: "24", retencion_resumen_meses: "12", retencion_transcripcion_meses: "6" })], "PUT", "/panel/integracion-crm"],
  "llaves › crearLlaveAction": [[{}, form({ nombre: "x", scopes: "MENSAJES_ENVIAR" })], "POST", "/api-keys"],
  "llaves › revocarLlaveAction": [[ID, {}, form()], "DELETE", `/api-keys/${ID}`],
  "mi-empresa/atencion › guardarAtencionAction": [[ID, true, {}, form({ hereda: "on" })], "PUT", `/mi-empresa/ruteo/personas/${ID}/atencion`],
  "ruteo › guardarConfigAction": [[{}, CONFIG_RUTEO], "PUT", "/mi-empresa/ruteo/config"],
  "ruteo › activarAction": [[], "POST", "/mi-empresa/ruteo/activar"],
  "ruteo › desactivarAction": [[], "POST", "/mi-empresa/ruteo/desactivar"],
  "ruteo › buscarPersonasAction": [["ana"], undefined, "/mi-empresa/personas?pagina=1&tamanio=20&q=ana"],
  "ruteo/ausencias › crearAusenciaAction": [[{}, AUSENCIA], "POST", "/mi-empresa/ruteo/ausencias"],
  "ruteo/ausencias › editarAusenciaAction": [[ID, {}, AUSENCIA], "PATCH", `/mi-empresa/ruteo/ausencias/${ID}`],
  "ruteo/ausencias › eliminarAusenciaAction": [[ID], "DELETE", `/mi-empresa/ruteo/ausencias/${ID}`],
  "ruteo/equipos › crearEquipoAction": [[{}, form({ clave: "ventas", nombre: "Ventas" })], "POST", "/mi-empresa/ruteo/equipos"],
  "ruteo/equipos › editarEquipoAction": [[ID, {}, form({ nombre: "Ventas" })], "PATCH", `/mi-empresa/ruteo/equipos/${ID}`],
  "ruteo/equipos › eliminarEquipoAction": [[ID], "DELETE", `/mi-empresa/ruteo/equipos/${ID}`],
  "ruteo/equipos › crearDesdePlantillaAction": [[], "POST", "/mi-empresa/ruteo/equipos/desde-plantilla"],
  "ruteo/vendedores › vincularAction": [["7", {}, form({ usuario_id: ID, respaldo_usuario_id: OTRO })], "PUT", "/mi-empresa/ruteo/vinculos/7"],
  "ruteo/vendedores › desvincularAction": [["7"], "DELETE", "/mi-empresa/ruteo/vinculos/7"],
  "ruteo/vendedores › confirmarSugeridasAction": [[], "POST", "/mi-empresa/ruteo/vinculos/confirmar-sugeridas"],
  "ruteo/vendedores › darAccesoAction": [[ID], "POST", `/mi-empresa/ruteo/personas/${ID}/dar-acceso`],
  "ruteo/vendedores › enviarAccesoAction": [[ID], "POST", `/mi-empresa/ruteo/personas/${ID}/enviar-acceso`],
  "seguimientos › guardarConfigAction": [[{}, form({ tope: "2", tope_antes: "1" })], "PUT", "/panel/seguimiento/config"],
  "seguimientos › reactivarMotivoAction": [["CARRITO", {}, form()], "PUT", "/panel/seguimiento/config"],
  "seguimientos › cancelarSeguimientoAction": [[ID, {}, form()], "POST", `/panel/seguimientos/${ID}/cancelar`],
  "seguimientos › registrarMarketingAction": [[ID, {}, form({ accion: "BAJA", nota: "lo pidió" })], "POST", `/panel/contactos/${ID}/marketing`],
  "webhooks › crearWebhookAction": [[{}, form({ url: "https://x.co/h", eventos: "MENSAJE_RECIBIDO" })], "POST", "/mi-empresa/webhooks-salientes"],
  "webhooks › quitarWebhookAction": [[ID, {}, form()], "DELETE", `/mi-empresa/webhooks-salientes/${ID}`],
};
const argsDe = (nombre: string) => VALIDOS[nombre]?.[0] ?? [ID, {}, form()];

/** Lo que contesta la API: sirve a todas (cada acción mira solo lo suyo). */
const RESPUESTA_API = { tarjetas: [], creados: [], existentes: [], confirmados: 1, omitidos: 0, plaintext: "s", secreto: "s", password_generada: "s" };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.headers = new Headers({ "next-action": "x" });
  mocks.leerSesion.mockResolvedValue({ tenantId: "e", usuarioId: "u" });
  mocks.apiFetch.mockImplementation(async (ruta: string) => {
    if (ruta === "/mi-empresa/canales") return [{ id: ID, renovable: true, credenciales_requeridas: ["access_token"] }];
    if (ruta.startsWith("/mi-empresa/personas?")) return { items: [{ usuario_id: ID, email: "ana@x.co" }], total: 1 };
    return RESPUESTA_API;
  });
});

/** Lo que importa un archivo del panel, siguiendo sus imports relativos. */
function alcanza(ruta: string, visto = new Set<string>()): Set<string> {
  if (visto.has(ruta)) return visto;
  visto.add(ruta);
  for (const { fileName } of ts.preProcessFile(readFileSync(ruta, "utf8")).importedFiles) {
    const destino = fileName.startsWith(".") && [".ts", ".tsx"].map((x) => join(dirname(ruta), fileName + x)).find((r) => delPanel.includes(r));
    if (destino) alcanza(destino, visto);
  }
  return visto;
}

describe("las páginas del panel", () => {
  const conAcciones = delPanel.filter((r) => r.endsWith("/page.tsx") && [...alcanza(r)].some((x) => deAcciones.includes(x)));

  // Sin el proveedor la pantalla no es de nadie y el servidor rechaza todo. En el marco no alcanza: no se vuelve a dibujar al navegar.
  it.each(conAcciones.map((r) => [relative(PANEL, r), r]))("%s dice para quién se dibujó", (_, ruta) => {
    expect(readFileSync(ruta, "utf8")).toMatch(/<PantallaDeLaPersona>/);
  });
  it("son todas las que guardan", () => expect(conAcciones.length).toBeGreaterThanOrEqual(19));
});

describe("las acciones del panel", () => {
  it("están todas en archivos que esta prueba recorre: ninguna suelta en una página ni en un `route.ts`", () => {
    expect(deAcciones.length).toBeGreaterThan(10);
    expect(delPanel.filter((r) => directivas(r).funciones > 0)).toEqual([]);
    expect(delPanel.filter((r) => /\/route\.tsx?$/.test(r))).toEqual([]);
    const raiz = process.cwd();
    const compartidas = ["lib", "componentes", "components"].flatMap((d) => archivos(join(raiz, d)));
    expect(compartidas.filter((r) => directivas(r).archivo || directivas(r).funciones > 0)).toEqual([]);
  });

  it("cada una tiene acá un pedido que sí se guarda", () => {
    expect(Object.keys(VALIDOS).sort()).toEqual(acciones.map(([nombre]) => nombre).sort());
  });

  it.each(acciones)("%s: con otra empresa, otra persona o los argumentos corridos no llama a la API", async (nombre, accion) => {
    const args = argsDe(nombre);
    for (const persona of ["otra:u", "e:otra", "", undefined, null, {}, [YO]]) {
      const r = await accion(persona, ...args);
      expect(r, String(persona)).toMatchObject({ error: expect.stringMatching(/otra empresa.*Recargá/), recargar: true });
    }
    // Sin la persona adelante, el id (o el estado previo) queda en su lugar: a lo sumo revienta, nunca guarda.
    await accion(...args).catch(() => {});
    expect(mocks.apiFetch).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  // Enviado antes de que la página termine de cargar no hay dónde mostrar el rechazo: React lo descarta y volvería, muda, la pantalla de la otra empresa.
  it.each(acciones)("%s: antes de hidratar, el rechazo se dice en su propia página", async (nombre, accion) => {
    mocks.headers = new Headers();
    await expect(accion("otra:u", ...argsDe(nombre))).rejects.toThrow("REDIRECT /otra-empresa");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });

  // Ligar ahí mismo cuelga la respuesta a un envío hecho antes de hidratar: ver `useAccionDeLaPersona` y `persona.test.tsx`.
  it("ningún formulario liga la acción dentro de `useActionState`", () => {
    const deCliente = [...delPanel, ...["componentes", "components"].flatMap((d) => archivos(join(process.cwd(), d)))];
    expect(deCliente.filter((r) => /useActionState(<[^(]*>)?\(\s*\w+\.bind\(/.test(readFileSync(r, "utf8")))).toEqual([]);
  });

  it("solo hablan con la API por `apiFetch`, que es lo que esta prueba mira", () => {
    expect(deAcciones.filter((r) => /\bfetch\(|apiStream/.test(readFileSync(r, "utf8")))).toEqual([]);
  });

  it("el panel no usa acciones de otra parte de la aplicación, salvo entrar y salir", () => {
    const raiz = process.cwd();
    const ajenas = archivos(join(raiz, "app")).filter((r) => !delPanel.includes(r) && directivas(r).archivo && !r.endsWith("app/entrar/acciones.ts"));
    expect(ajenas.length).toBeGreaterThan(5);
    const usadas = delPanel.flatMap((r) =>
      ts.preProcessFile(readFileSync(r, "utf8")).importedFiles.map(({ fileName }) => (fileName.startsWith("@/") ? join(raiz, fileName.slice(2)) : join(dirname(r), fileName))),
    );
    expect(ajenas.filter((r) => usadas.includes(r.replace(/\.tsx?$/, "")))).toEqual([]);
  });

  it.each(acciones)("%s: la misma persona guarda como siempre", async (nombre, accion) => {
    const [args, metodo, ruta] = VALIDOS[nombre];
    const r = await accion(YO, ...args);
    expect(r).not.toHaveProperty("error");
    const [rutaPedida, init] = mocks.apiFetch.mock.calls.at(-1)!;
    expect([init?.method, rutaPedida]).toEqual([metodo, ruta]);
  });

  it.each(acciones)("%s: sin sesión va a /entrar", async (nombre, accion) => {
    mocks.leerSesion.mockResolvedValue(null);
    await expect(accion(YO, ...argsDe(nombre))).rejects.toThrow("REDIRECT /entrar");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
});
