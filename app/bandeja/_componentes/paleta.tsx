"use client";

import { PaletaComandos, type Comando } from "@/components/ui";
import { IconoCanal } from "@/componentes/canal";
import { datosBorrados, nombreDeConversacion, usuarioDeRed } from "@/lib/contacto";
import { ATAJOS, type Atajo } from "@/lib/bandeja/atajos";
import { pedir } from "@/lib/bandeja/cliente";
import { sePuedeSugerir } from "@/lib/bandeja/redactor";
import type { DetalleConversacion, FilaBandeja, PaginaBandeja, Pestania, Vista } from "@/lib/bandeja/tipos";
import { accionesDe, type IdAccion } from "./acciones";
import { PESTANIAS } from "./navegacion-bandeja";

type Props = {
  abierta: boolean;
  onCambio(abierta: boolean): void;
  yo: string;
  soloLectura: boolean;
  /** La conversación abierta, si ya cargó. */
  detalle: DetalleConversacion | null;
  vistas: Vista[];
  onAbrir(id: string): void;
  onPestania(pestania: Pestania): void;
  onVista(vista: Vista): void;
  onAccion(accion: IdAccion): void;
  /** Lo que también se hace con una tecla. */
  onAtajo(atajo: Atajo): void;
};

const RESULTADOS = 8;
const teclaDe = (atajo: string) => ATAJOS.find((a) => a.atajo === atajo)?.tecla;

const buscarEn = (pestania: Pestania, orden: string, q: string) =>
  pedir<PaginaBandeja>("conversaciones", { consulta: new URLSearchParams({ pestania, orden, q: q.slice(0, 100), tamanio: String(RESULTADOS) }) });

const comoTitulo = (f: FilaBandeja) => [nombreDeConversacion(f), usuarioDeRed(f.contacto), f.canal.nombre, f.estado === "CERRADA" && "Cerrada"].filter(Boolean).join(" · ");

/** Ctrl K: ir a una conversación, cambiar de pestaña o vista, y lo que se puede hacer con la abierta. */
export function Paleta({ abierta, onCambio, yo, soloLectura, detalle, vistas, onAbrir, onPestania, onVista, onAccion, onAtajo }: Props) {
  const conAtajo = (atajo: Atajo, titulo: string, grupo: string): Comando => ({ id: atajo, titulo, grupo, atajo: teclaDe(atajo), ejecutar: () => onAtajo(atajo) });

  const deLaAbierta = (): Comando[] => {
    // De una persona borrada no queda nada que hacer (la cabecera tampoco ofrece acciones).
    if (!detalle || soloLectura || datosBorrados(detalle)) return [];
    const grupo = "Esta conversación";
    const { puede_responder, puede_escribir } = detalle.permisos;
    return [
      ...(puede_responder ? [conAtajo("responder", "Responder", grupo)] : []),
      ...(puede_escribir ? [conAtajo("nota", "Nota interna", grupo)] : []),
      ...(puede_responder ? [conAtajo("rapida", "Respuestas rápidas", grupo)] : []),
      ...(sePuedeSugerir(detalle, detalle.ventana) ? [conAtajo("sugerir", "Sugerir una respuesta con IA", grupo)] : []),
      ...accionesDe(detalle, yo).map(({ id, texto }) => ({ id: `accion-${id}`, titulo: texto, grupo, atajo: teclaDe(id), ejecutar: () => onAccion(id) })),
    ];
  };

  const comandos: Comando[] = [
    ...deLaAbierta(),
    ...(Object.keys(PESTANIAS) as Pestania[]).map((p) => ({ id: `pestania-${p}`, titulo: PESTANIAS[p].nombre, grupo: "Ir a", ejecutar: () => onPestania(p) })),
    ...vistas.map((v) => ({ id: `vista-${v.id}`, titulo: v.nombre, grupo: "Vistas guardadas", ejecutar: () => onVista(v) })),
    conAtajo("ayuda", "Atajos de teclado", "Ayuda"),
  ];

  async function buscar(q: string): Promise<Comando[]> {
    const paginas = await Promise.all([buscarEn("todas", "prioridad", q), buscarEn("cerradas", "recientes", q)]);
    return paginas.flatMap((p) => p.items).map((f) => ({ id: `conversacion-${f.id}`, titulo: comoTitulo(f), icono: <IconoCanal tipo={f.canal.tipo} />, grupo: "Conversaciones", ejecutar: () => onAbrir(f.id) }));
  }

  return <PaletaComandos abierta={abierta} onCambio={onCambio} comandos={comandos} onBuscar={buscar} />;
}
