import { createServer, type Server } from "node:http";

/**
 * Una API del bot de mentira (`GET`/`PUT /panel/bot`) con las habilidades de conversa C1 (`src/bot/habilidades.ts`): mismas claves,
 * libertades y requisitos. Sirve para ver la pantalla en el navegador cuando la API real no está a mano. No llama a nada externo.
 */
export type EstadoBotFalso = {
  habilidades: Record<string, { activa: boolean; libertad: string }>;
  /** Falso: simula una API vieja (sin `habilidades` ni `habilidades_disponibles`). */
  conHabilidades: boolean;
  /** Simula el control de cifras por debajo de «Aplicar». */
  validadorBajo: boolean;
  /** Falso: simula una API anterior a B14 (sin `max_fotos`). */
  conMaxFotos: boolean;
  maxFotos: number;
  escrituras: unknown[];
};

export const estadoBotInicial = (): EstadoBotFalso => ({
  habilidades: {
    condiciones_comerciales: { activa: false, libertad: "INFORMA" }, cuotas: { activa: false, libertad: "INFORMA" },
    fotos: { activa: false, libertad: "INFORMA" }, seguimiento: { activa: false, libertad: "HACE" }, oportunidades: { activa: false, libertad: "HACE" },
    descuento_especial: { activa: false, libertad: "INFORMA" },
  },
  conHabilidades: true,
  validadorBajo: false,
  conMaxFotos: true,
  maxFotos: 5,
  escrituras: [],
});

const LIBERTADES: Record<string, string[]> = { condiciones_comerciales: ["INFORMA", "HACE"], cuotas: ["INFORMA", "PROPONE"], fotos: ["INFORMA"], seguimiento: ["HACE"], oportunidades: ["HACE"], descuento_especial: ["INFORMA", "PROPONE", "HACE"] };
const NOMBRES: Record<string, string> = { condiciones_comerciales: "Condiciones comerciales", cuotas: "Cuotas", fotos: "Fotos de clientes", seguimiento: "Recordatorios", oportunidades: "Oportunidades", descuento_especial: "Descuento especial" };

function vista(e: EstadoBotFalso) {
  const base = {
    activo: true, rubro: "COMERCIO", instrucciones: "", informacion: "", horario: {}, herramientas: [], herramientas_disponibles: [],
    erp_vinculado: false, max_pedidos_24h: 3, ...(e.conMaxFotos ? { max_fotos: e.maxFotos } : {}),
  };
  if (!e.conHabilidades) return base;
  const disponibles = Object.keys(LIBERTADES).map((clave) => ({
    clave, nombre: NOMBRES[clave], libertades: LIBERTADES[clave],
    falta: clave === "cuotas" && !e.habilidades.condiciones_comerciales.activa
      ? { codigo: "REQUIERE_HABILIDAD", mensaje: "Primero activá «Condiciones comerciales»." }
      : e.validadorBajo && e.habilidades[clave].activa
        ? { codigo: "VALIDADOR_BAJO", mensaje: "Para que el bot no diga precios equivocados, en Integración CRM el campo «Validador de números» tiene que estar en «Aplicar»." }
        : null,
  }));
  return { ...base, habilidades: e.habilidades, habilidades_disponibles: disponibles };
}

export function levantarApiBotFalsa(estado: { actual: EstadoBotFalso }, puerto: number): Promise<Server> {
  const server = createServer((req, res) => {
    void (async () => {
      const e = estado.actual;
      const ruta = new URL(req.url ?? "/", "http://x").pathname.replace(/^\/api\/v1/, "");
      const responder = (status: number, cuerpo: unknown) => {
        res.writeHead(status, { "content-type": "application/json" });
        res.end(JSON.stringify(cuerpo));
      };
      if (ruta === "/panel/bot" && req.method === "GET") return responder(200, vista(e));
      if (ruta === "/panel/bot/plantillas") return responder(200, {});
      if (ruta === "/panel/bot/pagos") return responder(409, { codigo: "SIN_ERP", message: "Conectá tu tienda para elegir el medio de pago que sugiere el bot." });
      if (ruta === "/panel/bot" && req.method === "PUT") {
        const trozos: Buffer[] = [];
        for await (const t of req) trozos.push(t as Buffer);
        const cuerpo = JSON.parse(Buffer.concat(trozos).toString("utf8")) as { habilidades?: Record<string, { activa?: boolean; libertad?: string }>; max_fotos?: number };
        e.escrituras.push(cuerpo);
        if (cuerpo.max_fotos !== undefined) {
          if (!Number.isInteger(cuerpo.max_fotos) || cuerpo.max_fotos < 0 || cuerpo.max_fotos > 5) return responder(400, { message: "El máximo de fotos por respuesta debe ser un número entero entre 0 y 5." });
          e.maxFotos = cuerpo.max_fotos;
        }
        const nuevas = { ...e.habilidades };
        for (const [k, h] of Object.entries(cuerpo.habilidades ?? {})) {
          if (!LIBERTADES[k]) return responder(400, { message: "Habilidad desconocida." });
          if (h.libertad !== undefined && !LIBERTADES[k].includes(h.libertad)) return responder(400, { message: `Lo que puede hacer el bot con «${NOMBRES[k]}» no es válido.` });
          nuevas[k] = { activa: h.activa ?? nuevas[k].activa, libertad: h.libertad ?? nuevas[k].libertad };
        }
        if (nuevas.cuotas.activa && !nuevas.condiciones_comerciales.activa) return responder(400, { message: "Para usar «Cuotas» primero activá «Condiciones comerciales»." });
        if (nuevas.descuento_especial.activa && !nuevas.seguimiento.activa) return responder(409, { codigo: "REQUIERE_SEGUIMIENTO", message: "El descuento especial necesita Recordatorios." });
        e.habilidades = nuevas;
        return responder(200, vista(e));
      }
      return responder(404, { statusCode: 404, message: "Not Found" });
    })().catch(() => { res.writeHead(500); res.end(); });
  });
  return new Promise((ok) => server.listen(puerto, "127.0.0.1", () => ok(server)));
}
