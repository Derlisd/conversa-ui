import { createServer, type Server } from "node:http";

/**
 * Una API de recordatorios de mentira (`/panel/seguimiento…` y `/operador/empresas/:id/seguimiento…`) con el contrato de CC8
 * (`vsv/CC8-report.md`): mismos campos, mismos filtros y la misma regla de búsqueda por teléfono (completo o últimos 4 dígitos).
 * Sirve para ver las pantallas en el navegador sin la API real. No llama a nada externo.
 */
export const ID_EMPRESA_FALSA = "0b6f3c1e-8d7a-4f55-9b0c-2a1d3e4f5a6b";
const CONTACTO = (n: number) => `c0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const SEG = (n: number) => `a0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

type Fila = {
  id: string; contacto_id: string; nombre: string | null; e164: string; conversacion_id: string; motivo: string; estado: "ACTIVO" | "CERRADO";
  resultado: string | null; intentos_hechos: number; intentos_enviados: number; proximo_en: string | null; creado_en: string; compra_codigo: string | null;
};
export type EstadoSeguimientoFalso = {
  /** Falso: simula una API anterior a los recordatorios (404 en todo). */
  conRecordatorios: boolean;
  config: Record<string, unknown>;
  filas: Fila[];
  escrituras: { ruta: string; cuerpo: unknown }[];
  resumen: Record<string, number>;
  /** Falso: simula un 500 al leer la lista. */
  listaRota: boolean;
  /** AGENTE: la lista sí; configuración, resumen, cancelar y permisos dan 403 (como `RolGuard` de la API). */
  rol: "ADMIN" | "AGENTE";
};

const NOMBRES = ["Ana Benítez", "Luis Gómez", null, "María Duarte", "Carlos Villalba", "Sofía Acosta", null, "Pedro Rojas", "Lucía Ferreira", "Jorge Báez"];
const RESULTADOS = ["COMPRO", "RESPONDIO", "BAJA", "PERSONA", "AGOTADO", "VENCIDO", "SIN_VIA", "CANCELADO", "FALLIDO", "PAUSADO_CALIDAD"];

export function estadoSeguimientoInicial(): EstadoSeguimientoFalso {
  const filas: Fila[] = Array.from({ length: 47 }, (_, i) => {
    const activo = i < 12;
    return {
      id: SEG(i + 1), contacto_id: CONTACTO(i + 1), nombre: NOMBRES[i % NOMBRES.length], e164: `+5959811${String(10000 + i * 37).slice(-5)}`.slice(0, 13),
      conversacion_id: CONTACTO(100 + i), motivo: i % 3 === 0 ? "LO_PIENSA" : "CARRITO", estado: activo ? "ACTIVO" : "CERRADO",
      resultado: activo ? null : RESULTADOS[i % RESULTADOS.length], intentos_hechos: activo ? i % 2 : 1 + (i % 2),
      // «No se pudo enviar» (SIN_VIA): intentos hechos, ninguno salió.
      intentos_enviados: activo ? i % 2 : RESULTADOS[i % RESULTADOS.length] === "SIN_VIA" ? 0 : 1 + (i % 2),
      proximo_en: activo ? new Date(Date.UTC(2026, 11, 17, 12 + (i % 6), 0)).toISOString() : null,
      creado_en: new Date(Date.UTC(2026, 11, 15 - (i % 14), 14, 30)).toISOString(), compra_codigo: !activo && i % 10 === 0 ? `PED-${1000 + i}` : null,
    };
  });
  return {
    conRecordatorios: true,
    listaRota: false,
    rol: "ADMIN",
    filas,
    escrituras: [],
    resumen: { programados: 47, enviados: 33, respondieron: 9, compraron: 5, bajas: 2, sin_via: 4 },
    config: {
      motivos: [
        { clave: "CARRITO", nombre: "Carrito sin terminar", activo: true, disponible: true, intentos_horas: [3, 22], pausado: null },
        { clave: "LO_PIENSA", nombre: "Lo está pensando", activo: false, disponible: true, intentos_horas: [3, 22], pausado: null },
        { clave: "DESCUENTO_SIN_USAR", nombre: "Descuento aprobado sin usar", activo: false, disponible: true, intentos_horas: [3, 22], pausado: null, requiere: { habilidad: "descuento_especial", nombre: "Descuento especial" } },
      ],
      horario: null,
      horario_efectivo: { lun: [{ desde: "09:00", hasta: "20:00" }], mar: [{ desde: "09:00", hasta: "20:00" }], mie: [{ desde: "09:00", hasta: "20:00" }], jue: [{ desde: "09:00", hasta: "20:00" }], vie: [{ desde: "09:00", hasta: "20:00" }], sab: [{ desde: "09:00", hasta: "20:00" }] },
      tope_por_contacto_7d: 2,
      canales: [
        { canal_id: "k1", nombre: "+595 981 000 111", calidad: "GREEN", plantillas: [{ clave: "carrito_marketing", estado: "APROBADA" }, { clave: "lo_piensa_marketing", estado: "PENDIENTE" }] },
        { canal_id: "k2", nombre: "+595 982 000 222", calidad: "YELLOW", plantillas: [{ clave: "carrito_marketing", estado: "RECHAZADA" }] },
      ],
      costo_plantilla: { importe: "0.0625", moneda: "USD", sin_dato: 0 },
    },
  };
}

const mascara = (e: string) => `${e.slice(0, 4)} ••• ••${e.slice(-4)}`;
const sinAcentos = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

function listar(e: EstadoSeguimientoFalso, q: URLSearchParams) {
  const tam = Math.min(100, Math.max(1, Number(q.get("tamanio") ?? 20)));
  const pagina = Math.max(1, Number(q.get("pagina") ?? 1));
  let filas = e.filas.filter((f) => (!q.get("estado") || f.estado === q.get("estado")) && (!q.get("motivo") || f.motivo === q.get("motivo")) && (!q.get("resultado") || f.resultado === q.get("resultado")));
  const busca = (q.get("q") ?? "").trim();
  if (busca) {
    const digitos = busca.replace(/[^\d]/g, "");
    if (/^[\d+\s()-]+$/.test(busca)) {
      // Solo el número completo o los últimos 4 dígitos; el nombre no (es solo dígitos).
      filas = filas.filter((f) => f.e164.replace(/\D/g, "") === digitos || (digitos.length === 4 && f.e164.endsWith(digitos)));
    } else filas = filas.filter((f) => sinAcentos(f.nombre ?? "").includes(sinAcentos(busca)));
  }
  const orden = q.get("orden") ?? "creado_en";
  const dir = q.get("dir") === "asc" ? 1 : -1;
  const clave = (f: Fila) => (orden === "proximo_en" ? (f.proximo_en ?? "") : orden === "contacto" ? sinAcentos(f.nombre ?? "") : orden === "motivo" ? f.motivo : f.creado_en);
  filas = [...filas].sort((a, b) => (clave(a) < clave(b) ? -dir : clave(a) > clave(b) ? dir : 0));
  const items = filas.slice((pagina - 1) * tam, pagina * tam).map((f) => ({
    id: f.id, contacto_id: f.contacto_id, contacto: { nombre: f.nombre, telefono: mascara(f.e164) }, conversacion_id: f.conversacion_id, motivo: f.motivo, estado: f.estado,
    resultado: f.resultado, intentos_hechos: f.intentos_hechos, intentos_enviados: f.intentos_enviados, proximo_en: f.proximo_en, creado_en: f.creado_en, compra_codigo: f.compra_codigo,
  }));
  return { items, total: filas.length, pagina, tamanio: tam };
}

export function levantarApiSeguimientoFalsa(estado: { actual: EstadoSeguimientoFalso }, puerto: number): Promise<Server> {
  const server = createServer((req, res) => {
    void (async () => {
      const e = estado.actual;
      const url = new URL(req.url ?? "/", "http://x");
      const ruta = url.pathname.replace(/^\/api\/v1/, "");
      const responder = (status: number, cuerpo?: unknown) => {
        if (cuerpo === undefined) {
          res.writeHead(status);
          return res.end();
        }
        res.writeHead(status, { "content-type": "application/json" });
        res.end(JSON.stringify(cuerpo));
      };
      const leerCuerpo = async () => {
        const trozos: Buffer[] = [];
        for await (const t of req) trozos.push(t as Buffer);
        return JSON.parse(Buffer.concat(trozos).toString("utf8") || "{}") as Record<string, unknown>;
      };
      // La consola.
      const op = /^\/operador\/empresas\/([^/]+)(\/.*)?$/.exec(ruta);
      if (op && op[1] === ID_EMPRESA_FALSA && !op[2] && req.method === "GET") {
        return responder(200, { id: ID_EMPRESA_FALSA, nombre: "Casa Duarte", slug: "casa-duarte", ruc: "80012345-6", estado: "ACTIVO", creado_en: "2026-01-10T12:00:00Z", cantidad_canales: 2, cantidad_personas: 3, techo_mensual: null });
      }
      const rutaEmpresa = op && op[1] === ID_EMPRESA_FALSA ? (op[2] ?? "") : null;
      if (!e.conRecordatorios && (ruta.includes("seguimiento"))) return responder(404, { statusCode: 404, message: "Not Found" });
      if (ruta === "/mi-empresa/personas") return e.rol === "ADMIN" ? responder(200, { items: [], total: 0, pagina: 1, tamanio: 1 }) : responder(403, { message: "Forbidden" });
      const soloAdmin = ruta.startsWith("/panel/") && !(ruta === "/panel/seguimientos" && req.method === "GET");
      if (soloAdmin && e.rol !== "ADMIN") return responder(403, { statusCode: 403, message: "Forbidden" });
      if ((ruta === "/panel/seguimiento/config" || rutaEmpresa === "/seguimiento/config") && req.method === "GET") return responder(200, e.config);
      if (ruta === "/panel/seguimiento/config" && req.method === "PUT") {
        const c = await leerCuerpo();
        e.escrituras.push({ ruta, cuerpo: c });
        const cfg = e.config as { motivos: { clave: string; activo: boolean; intentos_horas: number[]; pausado: unknown }[]; horario: unknown; horario_efectivo: unknown; tope_por_contacto_7d: number };
        for (const m of (c.motivos as { clave: string; activo?: boolean; intentos_horas?: number[] | null }[] | undefined) ?? []) {
          const x = cfg.motivos.find((y) => y.clave === m.clave);
          if (!x) return responder(400, { message: "Ese recordatorio no existe." });
          if (m.intentos_horas && (m.intentos_horas.length > 3 || m.intentos_horas.some((h) => h < 1 || h > 47))) return responder(400, { message: "Cada recordatorio tiene que salir entre 1 y 47 horas después del último mensaje: el carrito vence a las 48 horas." });
          if (m.activo !== undefined) {
            x.activo = m.activo;
            if (m.activo) x.pausado = null;
          }
          if (m.intentos_horas === null) x.intentos_horas = [3, 22];
          else if (m.intentos_horas) x.intentos_horas = m.intentos_horas;
        }
        if ("horario" in c) {
          cfg.horario = c.horario;
          if (c.horario) cfg.horario_efectivo = c.horario;
        }
        if (c.tope_por_contacto_7d !== undefined) {
          if (c.tope_por_contacto_7d !== 1 && c.tope_por_contacto_7d !== 2) return responder(400, { message: "El tope tiene que ser 1 o 2." });
          cfg.tope_por_contacto_7d = c.tope_por_contacto_7d;
        }
        return responder(200, e.config);
      }
      if ((ruta === "/panel/seguimientos" || rutaEmpresa === "/seguimientos") && req.method === "GET") return e.listaRota ? responder(500, { message: "x" }) : responder(200, listar(e, url.searchParams));
      if (ruta === "/panel/seguimientos/resumen") return responder(200, e.resumen);
      const canc = /^\/panel\/seguimientos\/([^/]+)\/cancelar$/.exec(ruta);
      if (canc && req.method === "POST") {
        const f = e.filas.find((x) => x.id === canc[1]);
        if (!f) return responder(404, { message: "No encontramos ese recordatorio." });
        if (f.estado === "CERRADO") return responder(409, { message: "Ese recordatorio ya terminó" });
        e.escrituras.push({ ruta, cuerpo: null });
        f.estado = "CERRADO";
        f.resultado = "CANCELADO";
        f.proximo_en = null;
        return responder(204);
      }
      const mk = /^\/panel\/contactos\/([^/]+)\/marketing$/.exec(ruta);
      if (mk && req.method === "POST") {
        const c = await leerCuerpo();
        if (typeof c.nota !== "string" || c.nota.length < 5 || c.nota.length > 200) return responder(400, { message: "La nota tiene que tener entre 5 y 200 caracteres." });
        e.escrituras.push({ ruta, cuerpo: c });
        if (c.baja) for (const f of e.filas) if (f.contacto_id === mk[1] && f.estado === "ACTIVO") Object.assign(f, { estado: "CERRADO", resultado: "BAJA", proximo_en: null });
        return responder(204);
      }
      return responder(404, { statusCode: 404, message: "Not Found" });
    })().catch(() => {
      res.writeHead(500);
      res.end();
    });
  });
  return new Promise((ok) => server.listen(puerto, "127.0.0.1", () => ok(server)));
}
