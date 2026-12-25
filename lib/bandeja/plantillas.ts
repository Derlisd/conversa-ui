/** Las plantillas de una conversación, lo que cuestan y la ventana de 24 h, que se leen juntas. Lo usan componentes de cliente. */
import { useCallback, useEffect, useState } from "react";
import { pedir } from "./cliente";
import { mensajeDeError } from "./errores";
import { ahoraDelServidor } from "./reloj";
import type { Plantilla, Ventana } from "./tipos";

export type LecturaPlantillas = {
  /** Las últimas que se leyeron, aunque una relectura haya fallado. */
  plantillas: Plantilla[] | null;
  ventana: Ventana | null;
  cargando: boolean;
  error: string | null;
  recargar(): void;
};

/** `activo`: el canal tiene ventana o plantillas. `marca`: al cambiar (escribió el cliente) se vuelve a leer. */
export function usePlantillas(id: string, activo: boolean, marca: string | null): LecturaPlantillas {
  const [vez, setVez] = useState(0);
  const pedido = `${id}:${marca}:${vez}`;
  const [leido, setLeido] = useState<{ pedido: string; id: string; datos: { plantillas: Plantilla[]; ventana: Ventana } | null; error: string | null } | null>(null);
  useEffect(() => {
    if (!activo) return;
    const control = new AbortController();
    pedir<{ plantillas: Plantilla[]; ventana: Ventana }>(`conversaciones/${id}/plantillas`, { signal: control.signal }).then(
      (datos) => !control.signal.aborted && setLeido({ pedido, id, datos, error: null }),
      (error: unknown) => !control.signal.aborted && setLeido((previo) => ({ pedido, id, datos: previo?.id === id ? previo.datos : null, error: mensajeDeError(error) })),
    );
    return () => control.abort();
  }, [id, activo, pedido]);
  const recargar = useCallback(() => setVez((v) => v + 1), []);
  const propio = leido?.id === id ? leido : null;
  return { plantillas: propio?.datos?.plantillas ?? null, ventana: propio?.datos?.ventana ?? null, cargando: activo && propio?.pedido !== pedido, error: propio?.pedido === pedido ? propio.error : null, recargar };
}

/** La hora del servidor, que avanza cada minuto y justo cuando vence la ventana. */
export function useAhora(venceEn: string | null): Date {
  const [ahora, setAhora] = useState(() => new Date(ahoraDelServidor()));
  useEffect(() => {
    const mirar = () => setAhora(new Date(ahoraDelServidor()));
    const cada = setInterval(mirar, 60_000);
    const falta = venceEn ? Date.parse(venceEn) - ahoraDelServidor() : 0;
    const alVencer = falta > 0 ? setTimeout(mirar, falta + 250) : undefined;
    // En una pestaña de fondo los relojes se atrasan.
    document.addEventListener("visibilitychange", mirar);
    return () => {
      clearInterval(cada);
      clearTimeout(alVencer);
      document.removeEventListener("visibilitychange", mirar);
    };
  }, [venceEn]);
  return ahora;
}

/** El cuerpo con los datos puestos; lo que falta sigue como `{{n}}`. */
export const completar = (cuerpo: string, variables: string[]): string => cuerpo.replace(/\{\{\s*(\d+)\s*\}\}/g, (hueco, n: string) => variables[Number(n) - 1]?.trim() || hueco);

export function textoDeCosto(costo: Plantilla["costo_estimado"]): string {
  if (!costo) return "Costo no disponible";
  let monto: string;
  try {
    // Cuestan fracciones de centavo: con dos decimales parecería gratis.
    monto = new Intl.NumberFormat("es-PY", { style: "currency", currency: costo.moneda, maximumFractionDigits: 4 }).format(costo.monto);
  } catch {
    monto = `${costo.moneda} ${costo.monto}`;
  }
  return `Costo estimado: ${monto}`;
}
