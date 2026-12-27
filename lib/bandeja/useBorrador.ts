/** La sugerencia de respuesta de la IA: cuándo se pide, cuál vale y qué se dice si no se pudo. Nunca escribe ni manda nada. */
import { useCallback, useEffect, useRef, useState } from "react";
import { pedir } from "./cliente";
import { ErrorBandeja, mensajeDeError } from "./errores";
import { ahoraDelServidor } from "./reloj";
import { cambiarEntrada, leerEntrada, useEntrada, type Entrada } from "./redactor";

export type BorradorIa = { uso_id: string; texto: string; /** Datos que la IA escribió y nadie comprobó. */ no_verificados: string[] };
type Respuesta = { borrador: BorradorIa | null; motivo: string | null };

export type OpcionesBorrador = {
  /** La persona y la conversación, como en `redactor`. */
  llave: string;
  conversacionId: string;
  /** No hay nada escrito ni adjunto: solo así se muestra o se pide sola. */
  vacio: boolean;
  /** Se le puede escribir ahora al cliente (permisos, ventana, IA encendida) y no se está en una nota. */
  activo: boolean;
  /** La atiende quien mira y el cliente espera respuesta: se pide sola. */
  mia: boolean;
  ultimoEntrante: string | null;
  /** Cuándo llegó, si se sabe. */
  ultimoEntranteEn?: string | null;
  /** Cambia cuando contesta una persona. Lo que manda el bot no hace vieja una sugerencia. */
  ultimaRespuesta: string | null;
  /** Falso: el canal no usa plantillas y no hay que nombrarlas. */
  conPlantillas?: boolean;
};

/** Pasar de largo por una conversación no gasta. */
const AL_ABRIR_MS = 400;
/** El cliente suele escribir en varios mensajes seguidos: se espera a que termine. */
const TRAS_MENSAJE_MS = 2_500;
/** Otra pestaña la está preparando, y no hay aviso cuando termina. */
const REINTENTOS_MS = [4_000, 8_000, 15_000, 30_000, 30_000];

const NO_SE_PUDO = "No pudimos preparar una sugerencia. Probá de nuevo.";
const CAMBIO = "Hubo un mensaje nuevo mientras se preparaba: pedila de nuevo.";
const EN_CURSO = "Ya se está preparando una sugerencia: va a aparecer acá en un momento.";
export const IA_APAGADA = "La IA de la bandeja está apagada en tu empresa.";
const MOTIVOS: Record<string, string> = {
  IA_APAGADA,
  SIN_TECHO: "Se alcanzó el tope de IA de este mes: por ahora no hay sugerencias.",
  CLAVE_IA_RECHAZADA: "El proveedor de IA rechazó la clave de tu empresa: avisale a quien administra la cuenta.",
  TOPE_DIARIO: "Llegaste al máximo de sugerencias por hoy.",
  COPILOTO_FUERA_DEL_PLAN: "El plan de tu empresa no incluye las sugerencias de IA.",
  LLM_NO_DISPONIBLE: "La IA no está respondiendo ahora. Probá de nuevo en un rato.",
  MENSAJES_NO_DISPONIBLES: "No hay mensajes recientes para preparar una respuesta.",
  FUERA_DE_VENTANA: "La ventana de 24 h está cerrada: solo se puede mandar una plantilla.",
  SIN_PERMISO: "No tenés permiso para responder en esta conversación.",
  CONVERSACION_NO_ENCONTRADA: "Ya no tenés acceso a esta conversación.",
  BANDEJA_EN_MODO_CHATWOOT: "Tu empresa ahora atiende desde otra herramienta: desde acá no se puede responder.",
};
const CERRADA_SIN_PLANTILLAS = "Pasaron las 24 horas: la IA ya no puede sugerir una respuesta.";
const codigoDe = (e: unknown) => (e instanceof ErrorBandeja ? e.codigo : null);
const explicar = (e: unknown) => MOTIVOS[codigoDe(e) ?? ""] ?? (e instanceof ErrorBandeja && [0, 401, 429].includes(e.status) ? mensajeDeError(e) : NO_SE_PUDO);

type Estado = { /** La conversación y los mensajes para los que vale. */ de: string; conversacionId: string; sugerencia: BorradorIa | null; pidiendo: false | "solo" | "a mano"; error: string | null };
/** `aMano` puede cambiar en vuelo: la persona pidió lo que ya venía en camino. */
type Vuelo = { de: string; aMano: boolean; /** La prepara otra pestaña: se vuelve a preguntar. */ enCurso?: boolean };

/** Las claves de lo que le está saliendo al cliente, también si espera una decisión o no se sabe si salió. Una nota no le contesta. */
const saliendo = ({ envio, reintentos = {} }: Entrada): string[] => [
  ...(envio && envio.fase !== "fallo" && envio.contenido.clase !== "nota" ? [envio.clave] : []),
  ...Object.values(reintentos)
    .filter((r) => r.fase === "enviando" || r.fase === "incierto")
    .map((r) => r.clave),
];
const hayNueva = (claves: string, antes: string) => claves.split(" ").some((c) => c && !antes.split(" ").includes(c));

/** Como `setTimeout`, pero en una pestaña de fondo espera a que se la mire: una sugerencia que nadie ve también se paga. */
function programar(f: () => void, ms: number): () => void {
  const alVer = () => {
    if (document.visibilityState === "hidden") return;
    cancelar();
    f();
  };
  const reloj = setTimeout(() => {
    if (document.visibilityState !== "hidden") return f();
    document.addEventListener("visibilitychange", alVer);
  }, ms);
  const cancelar = () => {
    clearTimeout(reloj);
    document.removeEventListener("visibilitychange", alVer);
  };
  return cancelar;
}

export function useBorrador({ llave, conversacionId, vacio, activo, mia, ultimoEntrante, ultimoEntranteEn, ultimaRespuesta, conPlantillas = true }: OpcionesBorrador) {
  const de = `${conversacionId} ${ultimoEntrante} ${ultimaRespuesta}`;
  const nuevo: Estado = { de, conversacionId, sugerencia: null, pidiendo: false, error: null };
  const [estado, setEstado] = useState(nuevo);
  const [apagada, setApagada] = useState(false);
  // Lo de otra conversación, o de antes de otro mensaje del cliente o de una respuesta, no vale: se descarta sin esperar a ningún efecto.
  const interrumpida = estado.conversacionId === conversacionId && estado.pidiendo === "a mano";
  const vigente = estado.de === de ? estado : { ...nuevo, error: interrumpida ? CAMBIO : null };

  // Se le está contestando: lo que se veía ya no sirve, y no vuelve cuando termine de salir.
  const salidas = saliendo(useEntrada(llave)).join(" ");
  const [salidasVistas, setSalidasVistas] = useState(salidas);
  if (salidas !== salidasVistas) {
    setSalidasVistas(salidas);
    if (hayNueva(salidas, salidasVistas)) setEstado(nuevo);
  }

  const actual = useRef({ nuevo, vacio, activo, vigente });
  useEffect(() => {
    actual.current = { nuevo, vacio, activo, vigente };
  });
  const vuelo = useRef<Vuelo | null>(null);
  /** Cancela la próxima vuelta de lo que prepara otra pestaña. */
  const espera = useRef<(() => void) | undefined>(undefined);
  const enVuelo = () => (vuelo.current?.de === actual.current.nuevo.de ? vuelo.current : null);
  const soltar = useCallback(() => {
    vuelo.current = null;
    espera.current?.();
  }, []);
  useEffect(() => soltar, [soltar]);

  const lanzar = useCallback(
    async function lanzar(aMano: boolean, indicacion?: string, intento = 0, esperada = aMano): Promise<void> {
      soltar();
      const { nuevo: base } = actual.current;
      const este: Vuelo = { de: base.de, aMano: esperada, enCurso: intento > 0 };
      vuelo.current = este;
      const poner = (cambio: Partial<Estado>) => setEstado((e) => ({ ...(e.de === base.de ? e : base), ...cambio }));
      const vale = () => vuelo.current === este && actual.current.nuevo.de === base.de;
      poner({ pidiendo: esperada ? "a mano" : "solo", ...(!intento && { error: null }) });

      let motivo: string | null;
      let error: string | null = NO_SE_PUDO;
      try {
        const r = await pedir<Respuesta | undefined>(`conversaciones/${conversacionId}/borrador`, { metodo: "POST", cuerpo: aMano ? { indicacion } : { automatico: true }, propia: true });
        if (!vale()) return;
        vuelo.current = null;
        const b = r?.borrador;
        if (b?.texto) return poner({ sugerencia: { ...b, no_verificados: b.no_verificados ?? [] }, pidiendo: false, error: null });
        motivo = r?.motivo ?? null;
      } catch (e) {
        if (!vale()) return;
        vuelo.current = null;
        motivo = codigoDe(e);
        error = explicar(e);
      }
      if (motivo === "IA_APAGADA") setApagada(true);
      const demora = motivo === "EN_CURSO" ? REINTENTOS_MS[intento] : undefined;
      if (demora !== undefined) {
        este.enCurso = true;
        vuelo.current = este;
        if (este.aMano) poner({ pidiendo: "a mano", error: EN_CURSO });
        espera.current = programar(() => {
          if (actual.current.nuevo.de === base.de) void lanzar(false, undefined, intento + 1, este.aMano);
        }, demora);
        return;
      }
      if (aMano) return poner({ pidiendo: false, error: !conPlantillas && motivo === "FUERA_DE_VENTANA" ? CERRADA_SIN_PLANTILLAS : error });
      // La pidió a mano mientras venía la automática, que volvió sin nada: ahora sí se pide, y si no se puede se explica. Salvo que
      // ya no se le pueda responder o se haya escrito algo: se pagaría por algo que nadie va a ver.
      if (este.aMano && actual.current.activo && actual.current.vacio) return lanzar(true);
      poner({ pidiendo: false, error: null });
    },
    [conversacionId, soltar, conPlantillas],
  );

  // Una vez por mensaje del cliente. Si para entonces ya se está escribiendo, no se gasta en algo que nadie va a mirar.
  const para = activo && mia && !apagada ? ultimoEntrante : null;
  /** El mensaje para el que ya se pidió, sola o a mano, o que ya se contestó. */
  const pedida = useRef<string | null>(null);
  const yaAbierta = useRef(false);
  /** Lo que ya estaba al abrir. Lo que llega después puede ser el comienzo de varios seguidos. */
  const [alAbrir] = useState({ ultimoEntrante });
  const llegada = useRef(ultimoEntranteEn);
  useEffect(() => {
    llegada.current = ultimoEntranteEn;
  });
  /** Mientras sale algo no se pide: si el mensaje llegó después de ese envío, se espera a que termine. */
  const ocupada = salidas !== "";
  const programada = useRef<(() => void) | undefined>(undefined);
  useEffect(() => {
    const clave = `${conversacionId} ${para}`;
    // Al terminar un envío se espera más: el detalle nuevo dice si con eso quedó contestado.
    if (ocupada) yaAbierta.current = true;
    if (!para || ocupada || pedida.current === clave || leerEntrada(llave).sugerenciaVista === para) return;
    // Si acaba de escribir también se le da tiempo a terminar.
    const desdeQueLlego = llegada.current ? Math.max(0, ahoraDelServidor() - Date.parse(llegada.current)) : TRAS_MENSAJE_MS;
    const enseguida = !yaAbierta.current && !pedida.current && para === alAbrir.ultimoEntrante;
    programada.current = programar(
      () => {
        yaAbierta.current = true;
        // En la espera se pudo contestar o descartar.
        const entrada = leerEntrada(llave);
        if (entrada.sugerenciaVista === para || saliendo(entrada).length) return;
        const { vacio: libre, vigente: v } = actual.current;
        if (!libre || v.sugerencia || enVuelo()) return;
        pedida.current = clave;
        void lanzar(false);
      },
      enseguida ? Math.max(AL_ABRIR_MS, TRAS_MENSAJE_MS - desdeQueLlego) : TRAS_MENSAJE_MS,
    );
    return programada.current;
  }, [conversacionId, llave, para, ocupada, lanzar, alAbrir]);

  /** Ni lo que está en camino ni lo programado: para este mensaje del cliente ya no se pide sola. */
  const cancelar = useCallback(() => {
    soltar();
    programada.current?.();
    pedida.current = `${conversacionId} ${ultimoEntrante}`;
  }, [conversacionId, ultimoEntrante, soltar]);
  const salidasPrevias = useRef(salidas);
  useEffect(() => {
    if (hayNueva(salidas, salidasPrevias.current)) cancelar();
    else if (salidas) {
      // Al abrir ya estaba saliendo: si era la respuesta a este mensaje, tampoco se pide cuando termine.
      const { envio } = leerEntrada(llave);
      if (envio && envio.contenido.clase !== "nota" && envio.ultimoEntrante === ultimoEntrante) pedida.current = `${conversacionId} ${ultimoEntrante}`;
    }
    salidasPrevias.current = salidas;
  }, [salidas, cancelar, llave, conversacionId, ultimoEntrante]);

  /** Ya se usó o se descartó: no vuelve sola para ese mensaje del cliente, tampoco al reabrir la conversación. */
  function cerrar() {
    cancelar();
    setEstado(nuevo);
    cambiarEntrada(llave, { sugerenciaVista: ultimoEntrante });
  }

  return {
    sugerencia: activo && vacio ? vigente.sugerencia : null,
    pidiendo: activo && vigente.pidiendo !== false,
    error: vacio ? vigente.error : null,
    apagada,
    pedir(indicacion?: string): void {
      const en = enVuelo();
      if (en?.aMano) {
        // No se paga otra, pero que no parezca que el botón no anda.
        if (indicacion) setEstado((e) => ({ ...e, error: EN_CURSO }));
        return;
      }
      pedida.current = `${conversacionId} ${ultimoEntrante}`;
      if (!en || indicacion) return void lanzar(true, indicacion);
      en.aMano = true;
      setEstado((e) => ({ ...e, pidiendo: "a mano", error: en.enCurso ? EN_CURSO : null }));
    },
    /** El texto para el campo. Le avisa a la API; si eso falla, no cambia nada para la persona. */
    aceptar(): string {
      const s = vigente.sugerencia;
      if (!s) return "";
      cerrar();
      cambiarEntrada(llave, { deIa: true, porRevisar: s.no_verificados.length ? { texto: s.texto, datos: s.no_verificados } : null });
      pedir(`borradores/${s.uso_id}/aceptado`, { metodo: "POST", propia: true }).catch(() => undefined);
      return s.texto;
    },
    descartar: cerrar,
  };
}
