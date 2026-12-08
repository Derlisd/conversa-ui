"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, Users } from "lucide-react";
import { BarraListado, Button, Card, EmptyState, Etiqueta, useHidratado } from "@/components/ui";
import { FICHA, LISTA_FICHAS } from "../../../estilos";
import { GenerarEnlace } from "./enlace";

export type FilaAdministrador = { usuario_id: string; email: string; en_chatwoot: boolean };

/** Cuántos administradores se ven por página. La lista es la de UNA empresa: llega entera y se busca y pagina acá, en el navegador. */
export const POR_PAGINA = 10;

/** Compara sin mayúsculas ni tildes: buscar «jose» encuentra «José». */
const plano = (t: string) => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/**
 * Los administradores de la empresa con su búsqueda por email y su paginador. Sin JavaScript no hay barra ni páginas: se ven todos
 * (la lista ya está en el HTML), así que nadie queda sin su enlace.
 */
export function ListaAdministradores({ tenantId, administradores, cuentaCreada }: { tenantId: string; administradores: FilaAdministrador[]; cuentaCreada: boolean }) {
  const hidratado = useHidratado();
  const [q, setQ] = useState("");
  const [pagina, setPagina] = useState(1);
  const filtrados = q.trim() === "" ? administradores : administradores.filter((a) => plano(a.email).includes(plano(q.trim())));
  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA));
  const actual = Math.min(pagina, totalPaginas);
  const visibles = hidratado ? filtrados.slice((actual - 1) * POR_PAGINA, actual * POR_PAGINA) : filtrados;

  return (
    <div className="flex flex-col gap-3">
      {hidratado ? (
        <Card className={FICHA}>
          <BarraListado
            busqueda={{
              valor: q,
              onCambiar: (v) => {
                setQ(v);
                setPagina(1);
              },
              placeholder: "Buscar por email",
              etiqueta: "Buscar administradores",
            }}
            conteo={q.trim() === "" ? `${administradores.length} ${administradores.length === 1 ? "administrador" : "administradores"}` : `${filtrados.length} ${filtrados.length === 1 ? "resultado" : "resultados"}`}
          />
        </Card>
      ) : null}
      {filtrados.length === 0 ? (
        <Card className={FICHA}>
          <EmptyState
            icono={<Users className="size-5" aria-hidden />}
            titulo="Ningún administrador coincide con la búsqueda."
            accion={{ etiqueta: "Limpiar la búsqueda", onClick: () => setQ("") }}
          />
        </Card>
      ) : (
        <ul className={LISTA_FICHAS} aria-label="Administradores">
          {visibles.map((a) => (
            <li key={a.usuario_id} data-usuario={a.usuario_id}>
              <Card className={FICHA}>
                <div className="flex flex-wrap items-baseline justify-between gap-3">
                  <span className="font-mono text-[13.5px] break-all text-ink">{a.email}</span>
                  <span data-en={a.en_chatwoot ? "si" : "no"}>
                    <Etiqueta tono={a.en_chatwoot ? "ok" : "neutro"}>{a.en_chatwoot ? "En la bandeja" : "Sin acceso todavía"}</Etiqueta>
                  </span>
                </div>
                {a.en_chatwoot && cuentaCreada ? <GenerarEnlace tenantId={tenantId} usuarioId={a.usuario_id} email={a.email} /> : null}
              </Card>
            </li>
          ))}
        </ul>
      )}
      {hidratado && totalPaginas > 1 ? (
        <nav aria-label="Páginas de administradores" className="flex items-center justify-end gap-1">
          <span className="me-1 text-xs text-muted-foreground tabular-nums">{`Página ${actual} de ${totalPaginas}`}</span>
          <Button variant="ghost" size="icon" aria-label="Anterior" disabled={actual <= 1} onClick={() => setPagina(actual - 1)}>
            <ChevronLeft aria-hidden />
          </Button>
          <Button variant="ghost" size="icon" aria-label="Siguiente" disabled={actual >= totalPaginas} onClick={() => setPagina(actual + 1)}>
            <ChevronRight aria-hidden />
          </Button>
        </nav>
      ) : null}
    </div>
  );
}
