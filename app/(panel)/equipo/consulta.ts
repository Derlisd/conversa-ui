import type { ConsultaDePersonas, RolDePersona } from "@/lib/panel";

/** Cuántas personas por página se ofrecen (la API acepta 1–100). */
export const TAMANIOS = [20, 50, 100] as const;
export const ROLES: readonly { valor: RolDePersona; etiqueta: string }[] = [
  { valor: "ADMIN", etiqueta: "Administrador" },
  { valor: "AGENTE", etiqueta: "Agente" },
];
export const etiquetaDeRol = (rol: string) => ROLES.find((r) => r.valor === rol)?.etiqueta ?? rol;

const uno = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/** Lo que la URL puede traer, saneado: lo inválido se descarta (nunca llega a la API ni rompe la pantalla). */
export function leerConsulta(params: Record<string, string | string[] | undefined>): ConsultaDePersonas {
  const pagina = Number.parseInt(uno(params.pagina), 10);
  const tamanio = Number.parseInt(uno(params.tamanio), 10);
  const rol = uno(params.rol);
  return {
    q: uno(params.q).trim().slice(0, 100),
    rol: rol === "ADMIN" || rol === "AGENTE" ? rol : "",
    pagina: Number.isFinite(pagina) && pagina >= 1 ? Math.min(pagina, 100000) : 1,
    tamanio: (TAMANIOS as readonly number[]).includes(tamanio) ? tamanio : TAMANIOS[0],
  };
}

/** La URL de `/equipo` con esta consulta; lo que está en su valor por defecto no se escribe. */
export function urlDeEquipo(c: ConsultaDePersonas): string {
  const q = new URLSearchParams();
  if (c.q) q.set("q", c.q);
  if (c.rol) q.set("rol", c.rol);
  if (c.pagina > 1) q.set("pagina", String(c.pagina));
  if (c.tamanio !== TAMANIOS[0]) q.set("tamanio", String(c.tamanio));
  const s = q.toString();
  return s ? `/equipo?${s}` : "/equipo";
}
