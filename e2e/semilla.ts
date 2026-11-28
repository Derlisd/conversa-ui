import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";

/**
 * Siembra y limpieza de empresas de prueba para "Hoy", compartida por
 * `e2e/hoy.spec.ts` y `scripts/capturar.ts` (la captura reproducible). Hay que
 * sembrar por SQL porque no existe endpoint que cree mensajes ni entregas.
 *
 * Este módulo no importa Playwright ni Next: lo cargan Playwright y Node a
 * secas (Node 24 saca los tipos solo), por eso los imports llevan `.ts`.
 *
 * **La limpieza está acotada a los ids que quien llama sembró**: ni patrones por
 * nombre o slug, ni nada que pueda alcanzar datos ajenos. `limpiar` verifica al
 * final que no quede ninguna fila y LANZA si queda alguna.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function psql(sql: string): string {
  return execFileSync(
    "docker",
    ["exec", "-i", "conversa-postgres-1", "psql", "-U", "conversa", "-d", "conversa", "-v", "ON_ERROR_STOP=1", "-tA"],
    { input: sql, encoding: "utf8", timeout: 30_000 },
  );
}

export type EmpresaSembrada = { id: string; nombre: string; slug: string };

export function nuevaEmpresa(nombre: string, slugBase: string): EmpresaSembrada {
  return { id: randomUUID(), nombre, slug: slugBase };
}

type Opciones = { ruc?: string; diasDeAlta?: number };

/**
 * Una empresa con un canal de WhatsApp y `mensajes` salientes de hoy, de los
 * cuales `fallidos` están FALLIDOS (cuentan también en `mensajes`, igual que el
 * tablero). `creadas` recibe el id ANTES de insertar: si el insert falla a
 * medias, la limpieza igual lo busca.
 */
export function sembrarEmpresa(
  creadas: string[],
  e: EmpresaSembrada,
  techo: number,
  mensajes: number,
  fallidos = 0,
  { ruc = "80000001-9", diasDeAlta = 0 }: Opciones = {},
) {
  creadas.push(e.id);
  const canal = randomUUID();
  const contacto = randomUUID();
  const conversacion = randomUUID();
  psql(`
    BEGIN;
    INSERT INTO tenants (id, nombre, slug, ruc, techo_mensual, creado_en)
      VALUES ('${e.id}', '${e.nombre}', '${e.slug}', '${ruc}', ${techo}, now() - interval '${diasDeAlta} days');
    INSERT INTO canales (id, tenant_id, tipo, proveedor, identificador, credenciales_cifradas)
      VALUES ('${canal}', '${e.id}', 'WHATSAPP', 'META_CLOUD', 'sembrado-${e.id.slice(0, 8)}', 'no-es-una-credencial');
    INSERT INTO contactos (id, tenant_id, telefono_e164) VALUES ('${contacto}', '${e.id}', '+595981${Math.floor(100000 + Math.random() * 899999)}');
    INSERT INTO conversaciones (id, tenant_id, canal_id, contacto_id) VALUES ('${conversacion}', '${e.id}', '${canal}', '${contacto}');
    INSERT INTO mensajes (tenant_id, conversacion_id, direccion, tipo, texto, estado, fecha)
      SELECT '${e.id}', '${conversacion}', 'SALIENTE', 'TEXTO', 'sembrado', CASE WHEN n <= ${fallidos} THEN 'FALLIDO' ELSE 'ENVIADO' END::mensaje_estado, now() FROM generate_series(1, ${mensajes}) AS n;
    COMMIT;`);
}

/** `cantidad` entregas RENDIDAS hoy en un webhook propio de la empresa. */
export function sembrarEntregaRendida(tenantId: string, cantidad = 1) {
  const webhook = randomUUID();
  psql(`
    BEGIN;
    INSERT INTO webhooks_salientes (id, tenant_id, url, secreto_cifrado, eventos)
      VALUES ('${webhook}', '${tenantId}', 'http://127.0.0.1:9/sembrado-${webhook}', 'no-es-un-secreto', '{MENSAJE_RECIBIDO}');
    INSERT INTO webhook_entregas (tenant_id, webhook_id, evento, payload, estado, intentos, ultimo_status)
      SELECT '${tenantId}', '${webhook}', 'MENSAJE_RECIBIDO', '{}', 'RENDIDA', 5, 500 FROM generate_series(1, ${cantidad});
    COMMIT;`);
}

/** Borra SÓLO las empresas de `creadas` (y lo que cuelga de ellas) y lanza si queda algo. */
export function limpiar(creadas: string[]) {
  if (creadas.length === 0) return;
  for (const id of creadas) if (!UUID.test(id)) throw new Error("id de limpieza que no es un UUID");
  const ids = `ARRAY[${creadas.map((id) => `'${id}'`).join(",")}]::uuid[]`;
  psql(`
    BEGIN;
    DELETE FROM webhook_entrega_intentos WHERE entrega_id IN (SELECT id FROM webhook_entregas WHERE tenant_id = ANY(${ids}));
    DELETE FROM webhook_entregas WHERE tenant_id = ANY(${ids});
    DELETE FROM webhooks_salientes WHERE tenant_id = ANY(${ids});
    DELETE FROM mensajes WHERE tenant_id = ANY(${ids});
    DELETE FROM conversaciones WHERE tenant_id = ANY(${ids});
    DELETE FROM contactos WHERE tenant_id = ANY(${ids});
    DELETE FROM canales WHERE tenant_id = ANY(${ids});
    DELETE FROM operador_audit WHERE tenant_objetivo = ANY(${ids});
    DELETE FROM tenants WHERE id = ANY(${ids});
    COMMIT;`);
  const quedan = psql(`SELECT count(*) FROM tenants WHERE id = ANY(${ids});`).trim();
  if (quedan !== "0") throw new Error(`la limpieza dejó ${quedan} empresas sembradas en la base`);
}

/** Filas por tabla de lo que se siembra: para comprobar "antes == después" contando, no asumiendo. */
export function contarFilas(): string {
  return psql(`
    SELECT 'tenants=' || (SELECT count(*) FROM tenants)
      || ' canales=' || (SELECT count(*) FROM canales)
      || ' contactos=' || (SELECT count(*) FROM contactos)
      || ' conversaciones=' || (SELECT count(*) FROM conversaciones)
      || ' mensajes=' || (SELECT count(*) FROM mensajes)
      || ' webhooks=' || (SELECT count(*) FROM webhooks_salientes)
      || ' entregas=' || (SELECT count(*) FROM webhook_entregas)
      || ' intentos=' || (SELECT count(*) FROM webhook_entrega_intentos);`).trim();
}
