/**
 * El tablero de la bandeja: lo trae de la API, lo mueve en la pantalla antes de que conteste (y vuelve atrás si no puede) y le
 * aplica lo que llega en vivo. Mientras la persona arrastra, lo que viene del servidor espera: nada se mueve bajo el cursor.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { pedir } from "./cliente";
import { cambiarTarjeta, columnaDe, conservarTarjetas, moverTarjeta, quitarTarjeta, tarjetasDe, textoDeMotivo } from "./columnas";
import { ErrorBandeja, fallaDe, mensajeDeError, type Falla } from "./errores";
import type { CambioDeEtapa, ColumnaTablero, OrigenEtapa, Tablero, Tarjeta } from "./tipos";

export type EstadoTablero = {
  /** `null`: todavía no llegó nada. */
  columnas: ColumnaTablero[] | null;
  fase: "cargando" | "listo" | "error";
  error?: string;
  codigo?: string | null;
  sesionVencida?: boolean;
  caida?: Falla;
  /** Columnas pidiendo su página siguiente. */
  pidiendo: ReadonlySet<string>;
  /** Las que se acaban de mover solas, con lo que dice la marca. */
  marcas: ReadonlyMap<string, string>;
  /** La consulta a la que pertenece lo cargado. */
  clave: string;
};

export type CambioEnVivo = { id: string; etapa_id: string; anterior_id?: string; origen: OrigenEtapa | null; motivo: string | null };
export type ResultadoMover = { ok: true; anterior: string } | { ok: false; error: string; cambio: boolean };

const MARCA_MS = 6_000;
const vacio = (clave: string): EstadoTablero => ({ columnas: null, fase: "cargando", pidiendo: new Set(), marcas: new Map(), clave });

const esAborto = (e: unknown) => (e as { name?: unknown } | null)?.name === "AbortError";
const sinRepetir = (filas: Tarjeta[]) => [...new Map(filas.map((f) => [f.id, f])).values()];

export function useTablero(clave: string, activo: boolean) {
  const [estado, setEstado] = useState(() => vacio(clave));
  /** La verdad va acá, sin esperar al dibujo; el estado es su copia para pintar. */
  const actual = useRef(estado);
  const cambiar = useCallback((f: (e: EstadoTablero) => EstadoTablero) => {
    const nuevo = f(actual.current);
    if (nuevo === actual.current) return;
    actual.current = nuevo;
    setEstado(nuevo);
  }, []);

  const arrastrando = useRef(false);
  const retenidas = useRef<(() => void)[]>([]);
  /** Lo que llega del servidor: espera si se está arrastrando. */
  const delServidor = useCallback((f: () => void) => {
    if (arrastrando.current) retenidas.current.push(f);
    else f();
  }, []);

  /** Antes de mover una tarjeta en vivo, la pantalla mide dónde estaba. */
  const antesDeMover = useRef<((id: string) => void) | null>(null);
  /** Las que se están guardando: una respuesta anterior no las devuelve a su lugar viejo. */
  const guardando = useRef(new Map<string, string>());
  /**
   * Las que movió esta persona: una columna de más de una página puede dejarlas afuera al releer, y lo recién movido no puede
   * desaparecer. Se sueltan en cuanto se sabe algo más de la conversación. De cada una, a qué columna se la movió.
   */
  const fijadas = useRef(new Map<string, string>());
  const enCurso = useRef<{ control: AbortController; fin: boolean; promesa: Promise<unknown> } | null>(null);
  const vigente = useRef(clave);
  const relojes = useRef(new Set<ReturnType<typeof setTimeout>>());

  const cargar = useCallback((): Promise<unknown> => {
    enCurso.current?.control.abort();
    const propio = { control: new AbortController(), fin: false, promesa: Promise.resolve() as Promise<unknown> };
    enCurso.current = propio;
    const { signal } = propio.control;
    const consulta = vigente.current;
    propio.promesa = (async () => {
      const { columnas } = await pedir<Tablero>("tablero", { consulta: new URLSearchParams(consulta), signal });
      // Las columnas donde se había pedido más se traen hasta donde estaban.
      const completas = await Promise.all(
        columnas.map(async (columna) => {
          const antes = actual.current.clave === consulta ? (actual.current.columnas?.find((c) => c.etapa.id === columna.etapa.id)?.items.length ?? 0) : 0;
          let { items, siguiente } = columna;
          while (siguiente && items.length < antes) {
            const q = new URLSearchParams(consulta);
            q.set("cursor", siguiente);
            const pagina = await pedir<{ items: Tarjeta[]; siguiente: string | null }>(`tablero/${columna.etapa.id}`, { consulta: q, signal });
            items = sinRepetir([...items, ...pagina.items]);
            siguiente = pagina.siguiente;
          }
          return { ...columna, items, siguiente };
        }),
      );
      signal.throwIfAborted();
      delServidor(() => {
        // Retenida por un arrastre, pudo quedar vieja: la que la reemplazó es la que vale.
        if (signal.aborted || vigente.current !== consulta) return;
        cambiar((e) => {
          let nuevas = conservarTarjetas(e.columnas, completas);
          for (const [id, destino] of guardando.current) nuevas = moverTarjeta(nuevas, id, destino);
          for (const [id, destino] of fijadas.current) {
            const donde = columnaDe(nuevas, id);
            if (donde) {
              if (donde.etapa.id !== destino) fijadas.current.delete(id);
              continue;
            }
            const previa = tarjetasDe(e.columnas).find((t) => t.id === id);
            // Los totales que mandó la API ya la cuentan.
            if (previa) nuevas = nuevas.map((c) => (c.etapa.id === destino && c.siguiente ? { ...c, items: [previa, ...c.items] } : c));
          }
          return { ...e, columnas: nuevas, fase: "listo", error: undefined, codigo: undefined, sesionVencida: false, caida: undefined, clave: consulta };
        });
      });
    })()
      .catch((error: unknown) => {
        if (signal.aborted || esAborto(error)) return enCurso.current?.control.signal.aborted === false ? enCurso.current.promesa : undefined;
        const api = error instanceof ErrorBandeja ? error : null;
        cambiar((e) => ({ ...e, fase: e.columnas ? "listo" : "error", error: mensajeDeError(error), codigo: api?.codigo, sesionVencida: api?.status === 401, caida: fallaDe(error) }));
        return error;
      })
      .finally(() => {
        propio.fin = true;
      });
    return propio.promesa;
  }, [cambiar, delServidor]);

  useEffect(() => {
    vigente.current = clave;
    if (!activo) return;
    if (actual.current.clave !== clave) {
      fijadas.current.clear();
      cambiar(() => vacio(clave));
    }
    void cargar();
    return () => enCurso.current?.control.abort();
  }, [clave, activo, cargar, cambiar]);

  useEffect(() => {
    const pendientes = relojes.current;
    return () => pendientes.forEach(clearTimeout);
  }, []);

  /** La recarga del tiempo real: espera a la que esté en curso. Termina con el error, si falló. */
  const ponerAlDia = useCallback(async (): Promise<unknown> => {
    for (let previo = enCurso.current; previo && !previo.fin; previo = enCurso.current) await previo.promesa;
    return cargar();
  }, [cargar]);

  const reintentar = useCallback(() => {
    if (!actual.current.columnas) cambiar((e) => ({ ...e, fase: "cargando", error: undefined }));
    void cargar();
  }, [cargar, cambiar]);

  const cargarMas = useCallback(
    async (etapa: string) => {
      const { columnas, pidiendo, clave: consulta } = actual.current;
      const cursor = columnas?.find((c) => c.etapa.id === etapa)?.siguiente;
      if (!cursor || pidiendo.has(etapa)) return;
      cambiar((e) => ({ ...e, pidiendo: new Set(e.pidiendo).add(etapa) }));
      const terminar = (f: (c: ColumnaTablero) => ColumnaTablero, extra: Partial<EstadoTablero> = {}) =>
        cambiar((e) => {
          if (e.clave !== consulta) return e;
          const quedan = new Set(e.pidiendo);
          quedan.delete(etapa);
          return { ...e, ...extra, pidiendo: quedan, columnas: e.columnas && e.columnas.map((c) => (c.etapa.id === etapa ? f(c) : c)) };
        });
      try {
        const q = new URLSearchParams(consulta);
        q.set("cursor", cursor);
        const pagina = await pedir<{ items: Tarjeta[]; siguiente: string | null }>(`tablero/${etapa}`, { consulta: q });
        delServidor(() => {
          // Las que mientras tanto pasaron a otra columna ya están allá.
          const enOtras = new Set(tarjetasDe(actual.current.columnas?.filter((c) => c.etapa.id !== etapa) ?? null).map((t) => t.id));
          const nuevas = pagina.items.filter((t) => !enOtras.has(t.id));
          terminar((c) => ({ ...c, items: sinRepetir([...c.items, ...nuevas]), siguiente: pagina.siguiente }), { error: undefined });
          // La relectura en curso contó las tarjetas sin esta página: la pisaría.
          if (enCurso.current && !enCurso.current.fin) void cargar();
        });
      } catch (error) {
        terminar((c) => c, { error: mensajeDeError(error) });
        // Un cursor que venció se arregla trayendo todo de nuevo.
        if (error instanceof ErrorBandeja && error.codigo === "CURSOR_INVALIDO") void cargar();
      }
    },
    [cambiar, cargar, delServidor],
  );

  /** Sin `id`, todas. */
  const soltarFijada = useCallback((id?: string) => void (id === undefined ? fijadas.current.clear() : fijadas.current.delete(id)), []);

  const quitar = useCallback(
    (id: string) => {
      soltarFijada(id);
      delServidor(() => cambiar((e) => (e.columnas ? { ...e, columnas: quitarTarjeta(e.columnas, id) } : e)));
    },
    [cambiar, delServidor, soltarFijada],
  );

  const parchear = useCallback((id: string, parche: Partial<Tarjeta>) => cambiar((e) => (e.columnas ? { ...e, columnas: cambiarTarjeta(e.columnas, id, parche) } : e)), [cambiar]);

  /** `conversacion.etapa`: se mueve con lo que trae el evento; los totales exactos llegan con la recarga. */
  const porEtapa = useCallback(
    ({ id, etapa_id, anterior_id, origen, motivo }: CambioEnVivo) =>
      delServidor(() => {
        // Otro la llevó a otra parte: deja de retenerse donde la había puesto esta persona.
        if (fijadas.current.get(id) !== etapa_id && !guardando.current.has(id)) fijadas.current.delete(id);
        const columnas = actual.current.columnas;
        // Una etapa que esta pantalla no conoce (cambiaron las etapas, que no avisa): se relee todo, sin perder la tarjeta.
        if (columnas && !columnas.some((c) => c.etapa.id === etapa_id)) return void ponerAlDia();
        const origenColumna = columnas && columnaDe(columnas, id);
        // Ya está ahí (la movió esta misma persona) o no está cargada: no hay nada que deslizar.
        if (!columnas || !origenColumna || origenColumna.etapa.id === etapa_id || guardando.current.has(id)) return;
        // Salía de otra columna: es un aviso atrasado (o faltó uno). Lo resuelve la relectura que pide el mismo evento.
        if (anterior_id && anterior_id !== origenColumna.etapa.id) return;
        antesDeMover.current?.(id);
        const texto = textoDeMotivo(motivo) ?? (origen === "PERSONA" ? "La movió una persona" : "Se movió sola");
        cambiar((e) => ({
          ...e,
          columnas: moverTarjeta(e.columnas!, id, etapa_id, { etapa: { id: etapa_id, en: new Date().toISOString(), origen, motivo } }),
          marcas: new Map(e.marcas).set(id, texto),
        }));
        const reloj = setTimeout(() => {
          relojes.current.delete(reloj);
          cambiar((e) => {
            const marcas = new Map(e.marcas);
            marcas.delete(id);
            return { ...e, marcas };
          });
        }, MARCA_MS);
        relojes.current.add(reloj);
      }),
    [cambiar, delServidor, ponerAlDia],
  );

  const arrastre = useCallback((activo_: boolean) => {
    arrastrando.current = activo_;
    if (activo_) return;
    const pendientes = retenidas.current;
    retenidas.current = [];
    pendientes.forEach((f) => f());
  }, []);

  /**
   * Mueve ya en la pantalla y lo guarda. Con `null` no se hizo nada (no está, ya está ahí o se está guardando). Con `visto` se
   * guarda aunque la tarjeta ya no esté cargada.
   */
  const mover = useCallback(
    async (id: string, destino: string, motivo?: string, visto?: string): Promise<ResultadoMover | null> => {
      const columnas = actual.current.columnas;
      const origen = columnas && columnaDe(columnas, id);
      const estaba = origen?.etapa.id;
      const desde = visto ?? estaba;
      if (!columnas || !desde || estaba === destino || guardando.current.has(id)) return null;
      const antes = origen?.items.find((t) => t.id === id);
      fijadas.current.set(id, destino);
      guardando.current.set(id, destino);
      // Lo que ya salió a pedirse es de antes del cambio.
      enCurso.current?.control.abort();
      cambiar((e) => ({ ...e, columnas: moverTarjeta(e.columnas!, id, destino, { etapa: { id: destino, en: new Date().toISOString(), origen: "PERSONA", motivo: motivo ?? null } }) }));
      try {
        const r = await pedir<CambioDeEtapa>(`conversaciones/${id}/etapa`, { metodo: "PUT", cuerpo: { etapa_id: destino, desde_etapa_id: desde, ...(motivo ? { motivo } : {}) } });
        guardando.current.delete(id);
        parchear(id, { etapa: r.etapa });
        // No se espera a la que esté en curso: pudo leer antes del cambio y la devolvería a la columna vieja.
        void cargar();
        return { ok: true, anterior: r.anterior_id ?? desde };
      } catch (error) {
        guardando.current.delete(id);
        fijadas.current.delete(id);
        if (estaba) cambiar((e) => (e.columnas ? { ...e, columnas: moverTarjeta(e.columnas, id, estaba, { etapa: antes!.etapa }) } : e));
        void cargar();
        const cambio = error instanceof ErrorBandeja && error.codigo === "ETAPA_CAMBIO";
        return { ok: false, cambio, error: cambio ? "Alguien la movió antes. Te mostramos dónde quedó." : mensajeDeError(error) };
      }
    },
    [cambiar, parchear, cargar],
  );

  const acciones = useMemo(() => ({ ponerAlDia, reintentar, cargarMas, quitar, soltarFijada, parchear, porEtapa, arrastre, mover, antesDeMover }), [ponerAlDia, reintentar, cargarMas, quitar, soltarFijada, parchear, porEtapa, arrastre, mover]);
  // Entre que cambian los filtros y corre el efecto, lo cargado es de otra consulta: no se muestra.
  return { estado: estado.clave === clave ? estado : vacio(clave), ...acciones };
}

export type ControlTablero = ReturnType<typeof useTablero>;
