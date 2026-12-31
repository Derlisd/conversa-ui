import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Los mapeos y las guardas de `acciones.ts`, con `apiFetch` simulado y VALORES INVENTADOS.
 * Lo de acá no necesita un navegador ni la API, y a diferencia del e2e no corre con credenciales
 * reales: un fallo puede imprimir lo que quiera.
 */
const mocks = vi.hoisted(() => ({ apiFetch: vi.fn(), leerSesion: vi.fn() }));

vi.mock("@/lib/api", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/api")>()), apiFetch: mocks.apiFetch }));
vi.mock("@/lib/sesion", () => ({ leerSesion: mocks.leerSesion }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (destino: string) => {
    throw new Error(`REDIRECT ${destino}`);
  },
}));

import { ErrorApi } from "@/lib/api";
import { altaCanal, altaWhatsapp, bajaCanal, crearPlantillasAviso, leerVerifyToken, paginaDeRedes, reactivarCanal, renovarCredenciales } from "./acciones";

const TENANT = "11111111-1111-4111-8111-111111111111";
const CANAL = "22222222-2222-4222-8222-222222222222";
const TOKEN_INVENTADO = "token-inventado-AAAA";
const SECRETO_INVENTADO = "secreto-inventado-BBBB";

const formulario = (campos: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.set(k, v);
  return f;
};
const altaMeta = {
  tenant_id: TENANT,
  tipo: "WHATSAPP",
  proveedor: "META_CLOUD",
  identificador: "+595981000000",
  identificador_externo: "1234567890",
  cred_access_token: TOKEN_INVENTADO,
  cred_app_secret: SECRETO_INVENTADO,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.leerSesion.mockResolvedValue({ exp: 1 });
});

describe("alta de canal", () => {
  it("manda tipo, proveedor y credenciales, y va a la lista con ?alta=1", async () => {
    mocks.apiFetch.mockResolvedValue({ id: CANAL });
    await expect(altaCanal({}, formulario(altaMeta))).rejects.toThrow(`REDIRECT /empresas/${TENANT}/canales?alta=1`);
    const [ruta, init] = mocks.apiFetch.mock.calls[0];
    expect(ruta).toBe(`/operador/empresas/${TENANT}/canales`);
    expect(JSON.parse(init.body)).toEqual({
      tipo: "WHATSAPP",
      proveedor: "META_CLOUD",
      identificador: "+595981000000",
      identificador_externo: "1234567890",
      credenciales: { access_token: TOKEN_INVENTADO, app_secret: SECRETO_INVENTADO },
    });
  });

  it("un proveedor que no corresponde al tipo se rechaza SIN llamar a la API", async () => {
    const estado = await altaCanal({}, formulario({ ...altaMeta, tipo: "EMAIL" }));
    expect(estado.error).toBe("META_CLOUD no es un proveedor válido para un canal de tipo EMAIL.");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });

  it("un error no devuelve ninguna credencial, ni siquiera tipeada", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(500, { message: "CUERPO-CRUDO", token: SECRETO_INVENTADO }, "/x"));
    const estado = await altaCanal({}, formulario(altaMeta));
    const volcado = JSON.stringify(estado);
    expect(volcado.includes(TOKEN_INVENTADO) || volcado.includes(SECRETO_INVENTADO) || volcado.includes("CUERPO-CRUDO")).toBe(false);
    expect(estado.error).toBe("No pudimos dar de alta el canal ahora. Probá de nuevo en un momento.");
    // Lo no secreto sí vuelve, para no reescribirlo.
    expect(estado.valores?.identificador_externo).toBe("1234567890");
  });

  it.each([
    [409, "Ya existe un canal con ese identificador externo (puede ser de otra empresa)."],
    [400, "La API rechazó los datos: revisá que el proveedor corresponda al tipo y que no falte ningún dato."],
  ])("un %i de la API tiene mensaje propio", async (status, mensaje) => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(status, {}, "/x"));
    expect((await altaCanal({}, formulario(altaMeta))).error).toBe(mensaje);
  });

  it("META_CLOUD exige el phone_number_id; y todas las credenciales", async () => {
    expect((await altaCanal({}, formulario({ ...altaMeta, identificador_externo: "" }))).error).toContain("phone_number_id");
    expect((await altaCanal({}, formulario({ ...altaMeta, cred_app_secret: "  " }))).error).toContain("«Clave secreta de la aplicación (App secret)»");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });

  it("un tenant que no es UUID no llega a la ruta de la API", async () => {
    const estado = await altaCanal({}, formulario({ ...altaMeta, tenant_id: "../../auth" }));
    expect(estado.error).toBe("Esa empresa no existe.");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });

  it("sin sesión viva va a /entrar antes de llamar a la API", async () => {
    mocks.leerSesion.mockResolvedValue(null);
    await expect(altaCanal({}, formulario(altaMeta))).rejects.toThrow("REDIRECT /entrar");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
});

describe("renovar credenciales", () => {
  const datos = { tenant_id: TENANT, canal_id: CANAL, proveedor: "META_CLOUD", cred_access_token: TOKEN_INVENTADO, cred_app_secret: SECRETO_INVENTADO };

  it("PUT con las credenciales; el estado de éxito no repite nada de lo mandado", async () => {
    mocks.apiFetch.mockResolvedValue({ avisos: ["Vence mañana"] });
    const estado = await renovarCredenciales({}, formulario(datos));
    const [ruta, init] = mocks.apiFetch.mock.calls[0];
    expect(ruta).toBe(`/operador/empresas/${TENANT}/canales/${CANAL}/credenciales`);
    expect(init.method).toBe("PUT");
    expect(JSON.parse(init.body)).toEqual({ credenciales: { access_token: TOKEN_INVENTADO, app_secret: SECRETO_INVENTADO } });
    expect(estado).toEqual({ hecho: true, avisos: ["Vence mañana"] });
  });

  it("sin App secret manda solo el token: la API conserva el guardado", async () => {
    mocks.apiFetch.mockResolvedValue({ avisos: [] });
    expect((await renovarCredenciales({}, formulario({ ...datos, cred_app_secret: "" }))).hecho).toBe(true);
    expect(JSON.parse(mocks.apiFetch.mock.calls[0][1].body)).toEqual({ credenciales: { access_token: TOKEN_INVENTADO } });
  });

  it("sin access token no llama a la API", async () => {
    expect((await renovarCredenciales({}, formulario({ ...datos, cred_access_token: "" }))).error).toContain("Access token");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });

  it.each([
    [422, "TOKEN_INVALIDO", "no es válido o ya venció"],
    [422, "SECRETO_NO_COINCIDE", "no son de la misma app"],
    [422, "APP_SIN_SUSCRIPCION", "no te llegarían"],
    [502, "META_NO_RESPONDE", "Probá de nuevo"],
  ])("%s %s: dice que no guardó y qué hacer", async (status, codigo, texto) => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(status, { codigo }, "/x"));
    const { error, hecho } = await renovarCredenciales({}, formulario(datos));
    expect(hecho).toBeUndefined();
    expect(error).toContain("No se guardó nada.");
    expect(error).toContain(texto);
  });

  it("un canal de otra empresa (404 de la API) dice que no existe: nunca 403 ni un cruce", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(404, {}, "/x"));
    expect((await renovarCredenciales({}, formulario(datos))).error).toBe("Ese canal ya no existe en esta empresa.");
  });

  it("SMTP valida el puerto antes de mandar", async () => {
    const smtp = { tenant_id: TENANT, canal_id: CANAL, proveedor: "SMTP", cred_smtp_host: "h", cred_smtp_port: "99999", cred_smtp_user: "u", cred_smtp_pass: SECRETO_INVENTADO, cred_smtp_from: "f@x.com" };
    expect((await renovarCredenciales({}, formulario(smtp))).error).toContain("puerto");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });

  it("un error de la API no vuelca el cuerpo ni lo tipeado", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(500, { eco: SECRETO_INVENTADO }, "/x"));
    const estado = await renovarCredenciales({}, formulario(datos));
    expect(JSON.stringify(estado).includes(SECRETO_INVENTADO)).toBe(false);
  });
});

describe("verify token", () => {
  const datos = { tenant_id: TENANT, canal_id: CANAL };

  it("lo devuelve tal cual lo dio su endpoint propio", async () => {
    mocks.apiFetch.mockResolvedValue({ webhook_verify_token: TOKEN_INVENTADO });
    expect(await leerVerifyToken({}, formulario(datos))).toEqual({ token: TOKEN_INVENTADO });
    expect(mocks.apiFetch.mock.calls[0][0]).toBe(`/operador/empresas/${TENANT}/canales/${CANAL}/verify-token`);
  });

  it("un canal sin token (null) no inventa uno", async () => {
    mocks.apiFetch.mockResolvedValue({ webhook_verify_token: null });
    expect(await leerVerifyToken({}, formulario(datos))).toEqual({ token: null });
  });

  it("un canal ajeno da 'no existe', sin el cuerpo", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(404, { message: "CUERPO" }, "/x"));
    expect(await leerVerifyToken({}, formulario(datos))).toEqual({ error: "Ese canal ya no existe en esta empresa." });
  });
});

describe("alta guiada de WhatsApp", () => {
  const RUTA = `/operador/empresas/${TENANT}/canales/whatsapp`;
  const campos = { tenant_id: TENANT, waba_id: " 111222 ", phone_number_id: " 333444 ", access_token: `  ${TOKEN_INVENTADO}  ` };

  it("manda waba_id, phone_number_id y access_token recortados a la ruta nueva", async () => {
    mocks.apiFetch.mockResolvedValue({ telefono: "+595981000000", nombre_verificado: null, resultado: "CREADO", avisos: [] });
    await altaWhatsapp({}, formulario(campos));
    const [ruta, init] = mocks.apiFetch.mock.calls[0];
    expect(ruta).toBe(RUTA);
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ waba_id: "111222", phone_number_id: "333444", access_token: TOKEN_INVENTADO });
  });

  it("al terminar devuelve sólo lo no secreto de la respuesta", async () => {
    mocks.apiFetch.mockResolvedValue({
      canal_id: CANAL,
      telefono: "+595981000000",
      nombre_verificado: "Tienda",
      calidad: "GREEN",
      estado: "CONNECTED",
      resultado: "ACTUALIZADO",
      avisos: ["aviso uno"],
    });
    expect(await altaWhatsapp({}, formulario(campos))).toEqual({
      hecho: { telefono: "+595981000000", nombre_verificado: "Tienda", resultado: "ACTUALIZADO", avisos: ["aviso uno"] },
    });
  });

  const casos: [number, Record<string, unknown>, string | undefined, string][] = [
    [503, { codigo: "NO_CONFIGURADO" }, undefined, "Falta configurar la app de Meta en el servidor (META_APP_ID, META_APP_SECRET y META_WEBHOOK_VERIFY_TOKEN)."],
    [401, { codigo: "TOKEN_INVALIDO" }, "access_token", "El token no es válido o venció. Generá uno nuevo en el negocio del cliente."],
    [400, { codigo: "TOKEN_OTRA_APP" }, "access_token", "Ese token es de otra app de Meta. Generalo para nuestra app."],
    [403, { codigo: "TOKEN_SIN_PERMISOS" }, "access_token", "El token no tiene permiso sobre esa cuenta de WhatsApp. Revisá que el usuario de sistema tenga la cuenta asignada y los permisos whatsapp_business_management y whatsapp_business_messaging."],
    [404, { codigo: "NUMERO_NO_ENCONTRADO" }, "phone_number_id", "Meta no encuentra ese número con este token. Revisá el id del número."],
    [400, { codigo: "NUMERO_DE_OTRA_WABA" }, "phone_number_id", "Ese número no pertenece a esa cuenta de WhatsApp."],
    [400, { codigo: "NUMERO_SIN_REGISTRAR" }, "phone_number_id", "El número todavía no está activado en la API de WhatsApp. La empresa lo puede activar sola desde su panel: Canales → Conectar WhatsApp."],
    [400, { codigo: "NUMERO_NO_DISPONIBLE", estado: "BANNED" }, "phone_number_id", "Meta muestra el número como BANNED; no se puede conectar así."],
    [502, { codigo: "SUSCRIPCION_FALLIDA" }, undefined, "No se pudo suscribir nuestra app a la cuenta de WhatsApp. Probá de nuevo; si sigue, revisá los permisos del token."],
    [502, { codigo: "META_NO_RESPONDE" }, undefined, "Meta no respondió. Probá de nuevo en un momento."],
    [409, { codigo: "NUMERO_DE_OTRA_EMPRESA" }, "phone_number_id", "Ese número ya está conectado a otra empresa."],
    [409, { codigo: "NUMERO_EN_EMPRESA_DE_BAJA" }, "phone_number_id", "Ese número figura en una empresa dada de baja; hay que liberarlo primero."],
    [400, { message: ["waba_id must match"] }, undefined, "Revisá los datos: los ids son sólo números y el token no puede estar vacío."],
  ];
  it.each(casos)("cada código de error (%i %j) → su texto y su campo", async (status, cuerpo, campo, texto) => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(status, { ...cuerpo, message: "TEXTO DE LA API" }, RUTA));
    const r = await altaWhatsapp({}, formulario(campos));
    expect(r.error).toBe(texto);
    expect(r.campo).toBe(campo);
    expect(r.valores).toEqual({ waba_id: "111222", phone_number_id: "333444" });
    expect(r.hecho).toBeUndefined();
  });

  it("un estado de número raro no se copia a la pantalla", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(400, { codigo: "NUMERO_NO_DISPONIBLE", estado: "<b>x</b> con espacios" }, RUTA));
    const r = await altaWhatsapp({}, formulario(campos));
    expect(r.error).toBe("Meta muestra el número como desconocido; no se puede conectar así.");
  });

  it("un error sin código conocido da un mensaje genérico", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(500, { message: "boom" }, RUTA));
    expect((await altaWhatsapp({}, formulario(campos))).error).toBe("No pudimos dar de alta el número ahora. Probá de nuevo en un momento.");
    mocks.apiFetch.mockRejectedValue(new Error("red"));
    expect((await altaWhatsapp({}, formulario(campos))).error).toBe("No pudimos dar de alta el número ahora. Probá de nuevo en un momento.");
  });

  it("el token nunca está en el estado devuelto, ni tras un error ni tras el éxito", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(401, { codigo: "TOKEN_INVALIDO" }, RUTA));
    expect(JSON.stringify(await altaWhatsapp({}, formulario(campos)))).not.toContain(TOKEN_INVENTADO);
    mocks.apiFetch.mockResolvedValue({ telefono: "+1", nombre_verificado: null, resultado: "CREADO", avisos: [], access_token: TOKEN_INVENTADO });
    expect(JSON.stringify(await altaWhatsapp({}, formulario(campos)))).not.toContain(TOKEN_INVENTADO);
  });

  it("valida en el servidor sin llamar a la API: ids no numéricos, token vacío, empresa inválida", async () => {
    const malos = [
      { ...campos, waba_id: "12ab" },
      { ...campos, phone_number_id: "" },
      { ...campos, access_token: "   " },
      { ...campos, tenant_id: "nada" },
    ];
    for (const m of malos) expect((await altaWhatsapp({}, formulario(m))).error).toBeTruthy();
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });

  it("sin sesión → redirect a /entrar", async () => {
    mocks.leerSesion.mockResolvedValue(null);
    await expect(altaWhatsapp({}, formulario(campos))).rejects.toThrow("REDIRECT /entrar");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
});

describe("plantillas de avisos", () => {
  const datos = { tenant_id: TENANT, canal_id: CANAL };
  const fila = { clave: "PAGADO", nombre: "conversa_pedido_pagado", estado: "PENDIENTE", categoria: "UTILITY", motivo: null };

  it("crea por el POST propio y devuelve la lista", async () => {
    mocks.apiFetch.mockResolvedValue([fila]);
    expect(await crearPlantillasAviso({}, formulario(datos))).toEqual({ plantillas: [fila] });
    const [ruta, init] = mocks.apiFetch.mock.calls[0];
    expect(ruta).toBe(`/operador/empresas/${TENANT}/canales/${CANAL}/plantillas-aviso`);
    expect(init.method).toBe("POST");
  });

  it("ids inválidos: no llama a la API", async () => {
    expect(await crearPlantillasAviso({}, formulario({ tenant_id: "x", canal_id: CANAL }))).toEqual({ error: "Ese canal no existe." });
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });

  it("un canal ajeno da 'no existe', sin el cuerpo", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(404, { message: "CUERPO" }, "/x"));
    expect(await crearPlantillasAviso({}, formulario(datos))).toEqual({ error: "Ese canal ya no existe en esta empresa." });
  });

  it("otro fallo: mensaje propio", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(500, { message: "CUERPO" }, "/x"));
    const r = await crearPlantillasAviso({}, formulario(datos));
    expect(r.error).toBe("No pudimos crear las plantillas ahora. Probá de nuevo en un momento.");
  });
});

describe("bajaCanal y reactivarCanal", () => {
  beforeEach(() => {
    mocks.leerSesion.mockResolvedValue({});
    mocks.apiFetch.mockResolvedValue({});
  });

  it("la baja exige el motivo y no llama a la API sin él", async () => {
    await expect(bajaCanal(TENANT, CANAL, {}, formulario({ motivo: " x " }))).resolves.toMatchObject({ error: expect.stringContaining("motivo") });
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });

  it("la baja manda el motivo recortado a la ruta del canal", async () => {
    await expect(bajaCanal(TENANT, CANAL, {}, formulario({ motivo: "  el cliente lo cerró " }))).resolves.toEqual({ ok: true });
    expect(mocks.apiFetch).toHaveBeenCalledWith(`/operador/empresas/${TENANT}/canales/${CANAL}/baja`, { method: "POST", body: JSON.stringify({ motivo: "el cliente lo cerró" }) });
  });

  it("reactivar es un POST sin cuerpo", async () => {
    await expect(reactivarCanal(TENANT, CANAL, {}, new FormData())).resolves.toEqual({ ok: true });
    expect(mocks.apiFetch).toHaveBeenCalledWith(`/operador/empresas/${TENANT}/canales/${CANAL}/reactivar`, { method: "POST" });
  });

  it("un 409 muestra el mensaje de la API; un 404, que el canal ya no existe; un 500, texto propio", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(409, { message: "El canal ya está dado de baja" }, "/x"));
    await expect(bajaCanal(TENANT, CANAL, {}, formulario({ motivo: "motivo valido" }))).resolves.toEqual({ error: "El canal ya está dado de baja" });
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(404, null, "/x"));
    await expect(reactivarCanal(TENANT, CANAL, {}, new FormData())).resolves.toMatchObject({ error: expect.stringContaining("ya no existe") });
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(500, { message: "interno" }, "/x"));
    const r = await reactivarCanal(TENANT, CANAL, {}, new FormData());
    expect(r.error).toContain("No pudimos reactivar");
    expect(r.error).not.toContain("interno");
  });

  it("ids que no son UUID no llegan a la API", async () => {
    await expect(bajaCanal("x", CANAL, {}, formulario({ motivo: "motivo valido" }))).resolves.toMatchObject({ error: expect.stringContaining("ya no existe") });
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
});

describe("Instagram y Messenger", () => {
  const datos = { tenant_id: TENANT, pagina_id: "900000000000001", access_token: TOKEN_INVENTADO };
  const comprobado = {
    pagina: { id: "900000000000001", nombre: "Tienda Demo" },
    instagram: { id: "178410000000001", usuario: "tienda.demo" },
    permisos_faltan_instagram: [],
    instagram_anterior: { identificador: "@vieja", credenciales: "no-tiene-que-pasar" },
    conectados: { messenger: false, instagram: false },
    avisos: [],
  };
  const conectar = (extra: [string, string][] = [["canales", "MESSENGER"], ["canales", "INSTAGRAM"]]) => {
    const f = formulario({ ...datos, paso: "conectar" });
    for (const [k, v] of extra) f.append(k, v);
    return f;
  };
  const errorApi = (status: number, cuerpo: unknown) => new ErrorApi(status, cuerpo, "/x");

  it("el formulario manual no los admite", async () => {
    const r = await altaCanal({}, formulario({ ...altaMeta, tipo: "INSTAGRAM", proveedor: "META_INSTAGRAM" }));
    expect(r.error).toBeTruthy();
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });

  it("comprobar muestra lo encontrado y no devuelve el token", async () => {
    mocks.apiFetch.mockResolvedValue(comprobado);
    const r = await paginaDeRedes({}, formulario({ ...datos, paso: "comprobar" }));
    const [ruta, init] = mocks.apiFetch.mock.calls[0];
    expect(ruta).toBe(`/operador/empresas/${TENANT}/canales/meta/comprobar`);
    expect(JSON.parse(init.body)).toEqual({ pagina_id: "900000000000001", access_token: TOKEN_INVENTADO });
    expect(r.encontrado).toMatchObject({ pagina: { nombre: "Tienda Demo" }, instagram: { usuario: "tienda.demo" } });
    expect(r.encontrado?.instagram_anterior).toEqual({ identificador: "@vieja" });
    expect(JSON.stringify(r)).not.toContain(TOKEN_INVENTADO);
  });

  it("conectar manda los canales elegidos y devuelve lo conectado", async () => {
    mocks.apiFetch.mockResolvedValue({ canales: [{ canal_id: CANAL, proveedor: "META_MESSENGER", identificador: "Tienda Demo", resultado: "CREADO" }], avisos: [] });
    const r = await paginaDeRedes({}, conectar());
    const [ruta, init] = mocks.apiFetch.mock.calls[0];
    expect(ruta).toBe(`/operador/empresas/${TENANT}/canales/meta/conectar`);
    expect(JSON.parse(init.body).canales).toEqual(["MESSENGER", "INSTAGRAM"]);
    expect(r.hecho?.canales).toEqual([{ proveedor: "META_MESSENGER", identificador: "Tienda Demo", resultado: "CREADO" }]);
    expect(JSON.stringify(r)).not.toContain(TOKEN_INVENTADO);
  });

  it("sin elegir ningún canal no llama a la API, y conserva lo encontrado", async () => {
    const previo = { encontrado: comprobado };
    const r = await paginaDeRedes(previo as never, conectar([]));
    expect(r.error).toContain("Elegí");
    expect(r.encontrado).toBe(previo.encontrado);
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });

  it.each([
    [409, { codigo: "PAGINA_DE_OTRA_EMPRESA" }, "ya está conectada a otra empresa"],
    [409, { codigo: "PAGINA_EN_EMPRESA_DE_BAJA" }, "dada de baja en otra empresa"],
    [409, { codigo: "PAGINA_EN_USO" }, "otra operación en curso"],
    [422, { codigo: "TOKEN_SIN_PERMISOS", faltan: ["pages_messaging", "<script>"] }, "pages_messaging."],
    [422, { codigo: "SIN_INSTAGRAM" }, "no tiene una cuenta de Instagram vinculada"],
    [422, { codigo: "PAGINA_SIN_ACCESO" }, "no administra esa página"],
    [500, { message: "detalle interno" }, "No pudimos"],
  ])("el error %s se dice con un texto propio", async (status, cuerpo, texto) => {
    mocks.apiFetch.mockRejectedValue(errorApi(status, cuerpo));
    const r = await paginaDeRedes({}, formulario({ ...datos, paso: "comprobar" }));
    expect(r.error).toContain(texto);
    expect(r.error).not.toContain("script");
    expect(r.error).not.toContain("detalle interno");
  });

  it("renovar manda solo el access token y explica el error de la página", async () => {
    mocks.apiFetch.mockRejectedValue(errorApi(422, { codigo: "INSTAGRAM_CAMBIADO" }));
    const r = await renovarCredenciales({}, formulario({ tenant_id: TENANT, canal_id: CANAL, proveedor: "META_INSTAGRAM", cred_access_token: TOKEN_INVENTADO }));
    expect(JSON.parse(mocks.apiFetch.mock.calls[0][1].body)).toEqual({ credenciales: { access_token: TOKEN_INVENTADO } });
    expect(r.error).toContain("No se guardó nada");
    expect(r.error).toContain("otra cuenta de Instagram");
  });

  it("reactivar sin suscripción vuelve a la lista con el aviso", async () => {
    mocks.apiFetch.mockResolvedValue({ avisos: ["texto de la API"] });
    await expect(reactivarCanal(TENANT, CANAL, {}, new FormData())).rejects.toThrow(`REDIRECT /empresas/${TENANT}/canales?aviso=sin-suscripcion`);
  });
});
