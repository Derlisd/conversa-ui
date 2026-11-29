import { nombreDeTipo, type CanalTablero } from "@/lib/alertas";
import estilos from "./chip-canal.module.css";

const ABREVIATURA: Record<string, string> = { WHATSAPP: "WA", SMS: "SMS", EMAIL: "EMAIL", WEBHOOK: "HOOK" };

type Situacion = "sano" | "mal" | "aviso" | "incierto";

/**
 * Lo que sabemos del ESTADO de la sesión (el eje "chequeo"), aparte de si los mensajes fallan. Una medición rancia
 * no es una medición: cualquier estado con `rancio` es "no se puede saber", incluido un CONECTADO.
 */
function delChequeo(chequeo: CanalTablero["chequeo"]): { situacion: Situacion; texto: string } {
  if (chequeo.estado === null) return { situacion: "incierto", texto: "sin medir todavía: no se puede saber" };
  if (chequeo.rancio) return { situacion: "incierto", texto: "medición vencida: no se puede saber" };
  switch (chequeo.estado) {
    case "CONECTADO":
      return { situacion: "sano", texto: "conectado" };
    case "DESCONECTADO":
      return { situacion: "mal", texto: "desconectado, según el proveedor" };
    case "QR_PENDIENTE":
      return { situacion: "aviso", texto: "espera que se escanee el QR" };
    case "FALLA_INTERNA":
      return { situacion: "mal", texto: "no se pudo consultar" };
    case "NO_SONDEABLE":
      return { situacion: "incierto", texto: "el proveedor no se puede sondear: no se puede saber" };
    case "DESCONOCIDO":
      return { situacion: "incierto", texto: "no contestó: no se puede saber" };
    // Lugar reservado de CREDENCIAL_RECHAZADA (el proveedor afirma que la credencial no sirve): será "mal" (rojo, "! "),
    // con texto "credencial rechazada por el proveedor". Hoy no existe en `EstadoChequeo`; cuando se agregue, el `never` de abajo
    // hace que tsc marque ESTE switch (y sólo este) hasta que se le dé su caso.
    default: {
      const sinCubrir: never = chequeo.estado;
      return sinCubrir;
    }
  }
}

/**
 * El chip de un canal. Dice TRES cosas distintas, y ninguna depende sólo del color:
 *   - sano:   le preguntamos, contestó bien y la medición es fresca. Verde, sin marca.
 *   - mal:    sabemos que está mal (mensajes fallando, desconectado, QR pendiente, no se pudo consultar). "! ".
 *   - incierto: NO SE PUEDE SABER (proveedor no sondeable, no contestó, medición vencida, nunca medido). Neutro, "? ".
 *     Verde significa "sabemos que está bien": acá no lo sabemos, y confundirlo con sano es volver a mentir (§2.1).
 * `fallando` (mensajes) y `chequeo` (sesión) son dos ejes: se muestra el peor y se dicen los dos.
 * Es el único lugar donde existe ese lenguaje: "Hoy" y la pantalla de canales lo usan los dos, así la alerta y su
 * destino hablan igual.
 */
export function ChipCanal({ tipo, fallando, chequeo }: { tipo: string; fallando: boolean; chequeo: CanalTablero["chequeo"] }) {
  const sesion = delChequeo(chequeo);
  const situacion: Situacion = fallando ? "mal" : sesion.situacion;
  const dichos = [...(fallando ? ["fallando en las últimas 24 h"] : []), sesion.texto];
  const clase = { sano: estilos.vivo, mal: estilos.roto, aviso: estilos.aviso, incierto: estilos.incierto }[situacion];
  const marca = situacion === "mal" || situacion === "aviso" ? "! " : situacion === "incierto" ? "? " : "";
  return (
    <span className={`${estilos.ch} ${clase}`} title={`${nombreDeTipo(tipo)}: ${dichos.join("; ")}`}>
      {marca}
      {ABREVIATURA[tipo] ?? tipo}
      <span className={estilos.soloLector}>{` (${dichos.join("; ")})`}</span>
    </span>
  );
}
