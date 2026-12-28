"use client";

import { useCallback, useState, type FormEvent } from "react";
import { AccionConDialogo } from "../../../accion-con-dialogo";
import { DATOS_BORRADOS } from "@/lib/contacto";
import { Button, Campo, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Nota } from "@/components/ui";
import type { EstadoAccion } from "../../../accion";
import { buscarContactos, suprimirContacto, type ContactoBuscado, type PaginaContactos } from "./acciones";

export const TEXTO_SUPRIMIR =
  "Se borran sus mensajes, archivos, audios y transcripciones, notas, resúmenes y carritos, y su nombre y teléfono, en Conecta y en Chatwoot. Las compras ya hechas quedan en el sistema de ventas. En Novasis se anonimiza solo si todavía es un posible cliente. Los conteos y costos quedan, sin datos. No se puede deshacer.";

const fecha = (iso: string | null) => (iso ? iso.slice(0, 10) : "—");

/** Exportar y suprimir los datos de un contacto: se busca por teléfono (parcial) o nombre y se elige de la lista. */
export function PrivacidadContacto({ tenantId }: { tenantId: string }) {
  const [q, setQ] = useState("");
  const [consulta, setConsulta] = useState<string | null>(null);
  const [pagina, setPagina] = useState<PaginaContactos | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [elegido, setElegido] = useState<ContactoBuscado | null>(null);

  const cargar = useCallback(
    async (texto: string, numero: number) => {
      setBuscando(true);
      setError(null);
      const r = await buscarContactos(tenantId, texto, numero);
      setBuscando(false);
      if ("error" in r) setError(r.error);
      else {
        setPagina(r.datos);
        setConsulta(texto);
      }
    },
    [tenantId],
  );

  const buscar = (e: FormEvent) => {
    e.preventDefault();
    setElegido(null);
    void cargar(q, 1);
  };

  const id = elegido?.id ?? "";
  const suprimir = useCallback(
    async (previo: EstadoAccion, formData: FormData) => {
      const r = await suprimirContacto(tenantId, id, previo, formData);
      if (r.ok) {
        setElegido((e) => e && { ...e, nombre: DATOS_BORRADOS, telefono_mascara: "" });
        void cargar(consulta ?? "", pagina?.pagina ?? 1);
      }
      return r;
    },
    [tenantId, id, cargar, consulta, pagina?.pagina],
  );
  const paginas = pagina ? Math.max(1, Math.ceil(pagina.total / pagina.tamanio)) : 1;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Privacidad de un contacto</CardTitle>
        <CardDescription>Descargar o borrar lo que Conecta guarda de una persona. Buscala por teléfono o nombre y elegila de la lista.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <form onSubmit={buscar} className="flex flex-wrap items-end gap-3">
          <Campo etiqueta="Buscar contacto" ayuda="Parte del teléfono o del nombre. Vacío = los más recientes." className="min-w-56 flex-1">
            <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" spellCheck={false} />
          </Campo>
          <Button type="submit" disabled={buscando}>
            Buscar
          </Button>
        </form>
        {error ? <Nota tono="bad">{error}</Nota> : null}
        {pagina && pagina.items.length === 0 ? <p className="text-sm text-muted-foreground">No hay contactos que coincidan.</p> : null}
        {pagina && pagina.items.length > 0 ? (
          <div className="flex flex-col gap-2">
            <ul className="divide-y divide-line rounded-md border border-line text-sm">
              {pagina.items.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                  <span className="min-w-0">
                    <b className="font-medium text-ink">{c.nombre ?? "Sin nombre"}</b> <span className="font-mono text-muted-foreground">{c.telefono_mascara}</span>
                    <span className="block text-xs text-muted-foreground">
                      {c.canal ?? "—"} · último mensaje {fecha(c.ultimo_mensaje_en)}
                    </span>
                  </span>
                  <Button type="button" variant={elegido?.id === c.id ? "default" : "outline"} onClick={() => setElegido(c)}>
                    {elegido?.id === c.id ? "Elegido" : "Elegir"}
                  </Button>
                </li>
              ))}
            </ul>
            <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
              <span>
                {pagina.total} contacto{pagina.total === 1 ? "" : "s"} · página {pagina.pagina} de {paginas}
              </span>
              <span className="flex gap-2">
                <Button type="button" variant="outline" disabled={buscando || pagina.pagina <= 1} onClick={() => void cargar(consulta ?? "", pagina.pagina - 1)}>
                  Anterior
                </Button>
                <Button type="button" variant="outline" disabled={buscando || pagina.pagina >= paginas} onClick={() => void cargar(consulta ?? "", pagina.pagina + 1)}>
                  Siguiente
                </Button>
              </span>
            </div>
          </div>
        ) : null}
        {elegido ? (
          <div className="flex flex-wrap items-center gap-3 border-t border-line pt-3">
            <span className="text-sm text-ink">
              {elegido.nombre ?? "Sin nombre"} <span className="font-mono text-muted-foreground">{elegido.telefono_mascara}</span>
            </span>
            <a className="inline-flex h-9 items-center rounded-md border border-line px-3 text-sm font-medium text-ink hover:bg-surface-2" href={`/empresas/${tenantId}/contactos/${elegido.id}/exportar`} download>
              Exportar datos
            </a>
            <AccionConDialogo key={id} accion={suprimir} boton="Suprimir datos" titulo="Suprimir los datos del contacto" mensaje={TEXTO_SUPRIMIR} confirmar="Suprimir" enCurso="Suprimiendo…" destructivo variante="destructive">
              <Campo etiqueta="Para confirmar, escribí BORRAR" requerido>
                <Input name="confirmacion" type="text" required pattern="BORRAR" autoComplete="off" />
              </Campo>
            </AccionConDialogo>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
