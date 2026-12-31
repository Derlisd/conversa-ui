"use client";

import Link from "next/link";
import { useActionState, useId, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { BotonEnviar, Button, Campo, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Label, Nota, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Switch, Textarea } from "@/components/ui";
import { TextoDeError } from "@/componentes/aviso-de-accion";
import { conservarLoEscrito } from "@/componentes/conservar-lo-escrito";
import { DATOS_CLIENTE_POR_DEFECTO, DIAS_DEL_BOT, PAGO_SUGERIDO_POR_DEFECTO, RUBROS_DEL_BOT } from "@/lib/bot-constantes";
import type { BotDelPanel, MedioDePagoDeLaTienda, MetodoOnlineDelBot, DiaDelBot, FacturaDelBot, UbicacionDelBot, HerramientaDelBot, PlantillaDelBot, RubroDelBot } from "@/lib/panel";
import { AsistenteTextosBot, type TextosArmados } from "@/componentes/asistente-textos-bot";
import { ProbarBot, type ProbarBot as ProbarBotFn } from "@/componentes/probar-bot";
import { PersonalidadBot } from "@/componentes/personalidad-bot";
import { DESDE_TRATO, type PersonalidadDelBot } from "@/lib/personalidad-bot";
import { tratoDe } from "@/lib/textos-bot";
import { ReglasBot } from "@/componentes/reglas-bot";
import { HabilidadesBot } from "@/componentes/habilidades-bot";
import { canalesDelBot, soloSinTelefono, type CanalDeLaEmpresa } from "@/lib/alcance";
import type { EstadoBot } from "@/lib/bot-cuerpo";
import { MAX_INFORMACION, MAX_INSTRUCCIONES, MAX_PEDIDOS_24H, MENSAJE_TOPE_PEDIDOS, METODOS_ONLINE_DEL_BOT, MIN_PEDIDOS_24H, PEDIDOS_24H_POR_DEFECTO, FOTOS_POR_DEFECTO, FOTOS_SUGERIDAS, MAX_FOTOS, MENSAJE_MAX_FOTOS, MIN_FOTOS, leerMaxFotos, leerTopePedidos } from "@/lib/bot-limites";

const NOMBRE_DEL_DIA: Record<DiaDelBot, string> = { lun: "Lunes", mar: "Martes", mie: "Miércoles", jue: "Jueves", vie: "Viernes", sab: "Sábado", dom: "Domingo" };

const NOMBRE_DEL_RUBRO: Record<RubroDelBot, string> = { COMERCIO: "Comercio", GASTRONOMIA: "Gastronomía", SERVICIOS: "Servicios", SALUD: "Salud", OTRO: "Otro" };

const OPCIONES_FACTURA: { valor: FacturaDelBot; etiqueta: string }[] = [
  { valor: "si_pide", etiqueta: "Solo si la pide" },
  { valor: "preguntar", etiqueta: "Preguntar siempre" },
];
const OPCIONES_UBICACION: { valor: UbicacionDelBot; etiqueta: string }[] = [
  { valor: "no", etiqueta: "No pedir" },
  { valor: "pedir", etiqueta: "Pedirla" },
  { valor: "obligatoria", etiqueta: "Obligatoria" },
];

const NOMBRE_DEL_METODO: Record<MetodoOnlineDelBot, string> = { qr: "QR", tarjeta: "Tarjeta", billetera: "Billetera" };
// Radix Select no admite valor vacío: estos centinelas representan «ninguno» y «sin preferencia».
const NINGUNO = "__ninguno__";
const SIN_PREFERENCIA = "__sin_preferencia__";

/** Las que necesitan un teléfono para reconocer al cliente. */
const SOLO_CON_TELEFONO = ["verificar_identidad", "estado_de_cuenta"];

/** Formas online que el medio ofrece y el bot sabe recomendar; vacío si no hay medio o es manual. */
function formasDelMedio(medio: MedioDePagoDeLaTienda | undefined): MetodoOnlineDelBot[] {
  if (!medio || medio.tipo !== "online") return [];
  return METODOS_ONLINE_DEL_BOT.filter((m) => medio.metodos?.includes(m));
}


/** `guardar` es la acción de servidor que recibe el formulario: la del panel (`PUT /panel/bot`) o la de la consola del operador. */
export type GuardarBot = (previo: EstadoBot, formData: FormData) => Promise<EstadoBot>;

/** `canales` y `capturaLeads` son solo para avisar qué opción hoy no tiene efecto; sin el dato (`null`) no hay aviso. */
export function FormularioBot({ bot, plantillas, pagos, avisoSinErp, guardar, canales = null, capturaLeads = null, entregas = [], probar }: { entregas?: string[]; /** Sin ella no hay chat de prueba (la consola del operador). */ probar?: ProbarBotFn; bot: BotDelPanel; plantillas: Partial<Record<RubroDelBot, PlantillaDelBot>>; pagos: MedioDePagoDeLaTienda[] | null; avisoSinErp: string | null; guardar: GuardarBot; canales?: CanalDeLaEmpresa[] | null; capturaLeads?: boolean | null }) {
  const [estado, accion, enviando] = useActionState<EstadoBot, FormData>(guardar, {});
  const [activo, setActivo] = useState(bot.activo);
  const [rubro, setRubro] = useState<RubroDelBot>(bot.rubro);
  const [instrucciones, setInstrucciones] = useState(bot.instrucciones);
  // Sin trato elegido todavía rige el de las instrucciones: se muestra ese.
  const [personalidad, setPersonalidad] = useState<PersonalidadDelBot | undefined>(() => bot.personalidad && { ...bot.personalidad, trato: bot.personalidad.trato ?? DESDE_TRATO[tratoDe(bot.instrucciones)] });
  const [informacion, setInformacion] = useState(bot.informacion);
  const [prendidas, setPrendidas] = useState<string[]>(bot.herramientas);
  const [tope, setTope] = useState(String(bot.max_pedidos_24h ?? PEDIDOS_24H_POR_DEFECTO));
  // Una API vieja no manda `max_fotos`: el campo no se muestra y no se envía.
  const traeFotos = bot.max_fotos !== undefined;
  const [fotos, setFotos] = useState(String(bot.max_fotos ?? FOTOS_POR_DEFECTO));
  const [errorFotos, setErrorFotos] = useState<string | null>(null);
  // Una API vieja no manda `datos_cliente`: se muestran los valores por defecto y el formulario no los envía.
  const trae = bot.datos_cliente !== undefined;
  const dc = { ...DATOS_CLIENTE_POR_DEFECTO, ...bot.datos_cliente };
  const [cedula, setCedula] = useState(dc.cedula);
  const [factura, setFactura] = useState<FacturaDelBot>(dc.factura);
  const [ubicacion, setUbicacion] = useState<UbicacionDelBot>(dc.ubicacion);
  // Una API vieja no manda `pago_sugerido`, y sin la lista de medios no hay con qué elegir: en ambos casos no se envía.
  const ps = { ...PAGO_SUGERIDO_POR_DEFECTO, ...bot.pago_sugerido };
  const enviaPago = pagos !== null && bot.pago_sugerido !== undefined;
  // Un medio guardado que ya no está en la tienda se muestra como «Ninguno en especial».
  const [pagoMedio, setPagoMedio] = useState<string | null>(ps.medio_id !== null && pagos?.some((p) => p.id === ps.medio_id) ? ps.medio_id : null);
  const [pagoMetodo, setPagoMetodo] = useState<MetodoOnlineDelBot | null>(ps.metodo);
  // Si el medio guardado ya no está en la tienda no se borra al guardar: se sigue enviando tal cual hasta que se toque la sección.
  const medioPerdido = pagos !== null && ps.medio_id !== null && !pagos.some((p) => p.id === ps.medio_id);
  const [pagoTocado, setPagoTocado] = useState(false);
  const conservaPago = medioPerdido && !pagoTocado;
  const medioElegido = pagos?.find((p) => p.id === pagoMedio);
  const formas = formasDelMedio(medioElegido);
  // Si la forma ya no aplica al medio elegido, se manda sin preferencia.
  const metodoVigente = pagoMetodo !== null && formas.includes(pagoMetodo) ? pagoMetodo : null;
  const [errorTope, setErrorTope] = useState<string | null>(null);
  // Radix crea sus inputs de formulario recién al hidratar: lo que viaja sale de los `<input type="hidden">` de abajo, que ya
  // vienen en el HTML del servidor, y los controles de Radix van sin `name`.
  // Next oculta (Activity) la pantalla al salir y la muestra igual al volver: un «Cambios guardados» ya visto no tiene que reaparecer.
  const [avisoVisto, setAvisoVisto] = useState<EstadoBot | null>(null);
  // Ref con el último estado para leerlo en el cleanup del efecto de abajo (que corre al ocultarse la pantalla) sin re-suscribirlo.
  const estadoActual = useRef(estado);
  useLayoutEffect(() => {
    estadoActual.current = estado;
  });
  useLayoutEffect(() => {
    return () => {
      const e = estadoActual.current;
      if (e.guardado || e.error) setAvisoVisto(e);
    };
  }, []);
  const aviso = avisoVisto === estado ? {} : estado;
  const plantilla = plantillas[rubro];
  const [probando, setProbando] = useState(false);
  const idFormulario = useId();
  const [asistente, setAsistente] = useState(false);
  // Lo que había antes de escribir los textos, para «Deshacer».
  const [previo, setPrevio] = useState<{ instrucciones: string; informacion: string; prendidas: string[] } | null>(null);
  const aplicarTextos = (t: TextosArmados) => {
    setPrevio({ instrucciones, informacion, prendidas });
    setInstrucciones(t.instrucciones);
    setInformacion(t.informacion);
    // Las sugeridas que no están disponibles no se prenden; las no disponibles ya prendidas se conservan.
    const disponibles = new Set(bot.herramientas_disponibles.filter((h) => h.disponible).map((h) => h.nombre));
    const conservadas = bot.herramientas_disponibles.filter((h) => !h.disponible && prendidas.includes(h.nombre)).map((h) => h.nombre);
    setPrendidas([...t.herramientas.filter((n) => disponibles.has(n)), ...conservadas]);
    setAsistente(false);
  };
  const deshacerTextos = () => {
    if (!previo) return;
    setInstrucciones(previo.instrucciones);
    setInformacion(previo.informacion);
    setPrendidas(previo.prendidas);
    setPrevio(null);
  };
  const [cerrados, setCerrados] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(DIAS_DEL_BOT.map((d) => [d, !bot.horario[d]?.length])),
  );
  // Misma regla y mismo texto que la API; la acción del servidor la vuelve a juzgar.
  const validarAntesDeEnviar = (e: FormEvent<HTMLFormElement>) => {
    if (leerTopePedidos(tope) === null) {
      e.preventDefault();
      setErrorTope(MENSAJE_TOPE_PEDIDOS);
    } else if (traeFotos && leerMaxFotos(fotos) === null) {
      e.preventDefault();
      setErrorFotos(MENSAJE_MAX_FOTOS);
    } else setPrevio(null);
  };
  const sinCanalDelBot = canales !== null && canalesDelBot(canales).length === 0;
  const sinTelefono = canales !== null && soloSinTelefono(canales);
  const deFotos = bot.herramientas_disponibles.find((h) => h.nombre === "mostrar_productos");
  const faltaMostrar = deFotos !== undefined && (!deFotos.disponible || !prendidas.includes(deFotos.nombre));
  const interruptor = (h: HerramientaDelBot) => {
    const marcada = prendidas.includes(h.nombre);
    const id = `bot-herramienta-${h.nombre}`;
    return (
      <div key={h.nombre} className="flex items-start gap-3">
        <Switch
          id={id}
          checked={marcada}
          disabled={!h.disponible}
          onCheckedChange={(on) => setPrendidas((p) => (on ? [...p, h.nombre] : p.filter((n) => n !== h.nombre)))}
          className="mt-0.5"
        />
        {marcada ? <input type="hidden" name="herramienta" value={h.nombre} /> : null}
        <div className="min-w-0">
          <Label variante="opcion" htmlFor={id}>
            {h.etiqueta}
          </Label>
          <p className="mt-1 text-xs text-muted-foreground">
            {h.descripcion}
            {SOLO_CON_TELEFONO.includes(h.nombre) ? " No funciona en Instagram ni en Messenger." : null}
          </p>
          {marcada && sinTelefono && SOLO_CON_TELEFONO.includes(h.nombre) ? (
            <div className="mt-2">
              <Nota tono="warn">Hoy no tiene efecto: el bot solo atiende por Instagram o Messenger. Conectá WhatsApp (API de Meta) en <Link href="/canales" className="font-medium underline">Canales</Link>.</Nota>
            </div>
          ) : null}
        </div>
      </div>
    );
  };
  const disponibles = bot.herramientas_disponibles.filter((h) => h.disponible);
  const sinErp = bot.herramientas_disponibles.filter((h) => !h.disponible);
  return (
    <>
    <form id={idFormulario} action={accion} {...conservarLoEscrito(estado.recargar)} onSubmit={validarAntesDeEnviar} noValidate className={`mt-6 flex flex-col gap-6 ${probando ? "xl:pr-96" : ""}`}>
      {aviso.error && aviso.campo !== "habilidades" ? <Nota tono="bad"><TextoDeError estado={aviso} /></Nota> : null}
      {aviso.guardado ? (
        <div role="status">
          <Nota tono="ok">Cambios guardados.</Nota>
        </div>
      ) : null}

      <Card id="bot-estado" className="scroll-mt-4">
        <CardHeader>
          <CardTitle>Estado y horario</CardTitle>
          <CardDescription>Si el bot responde y a qué horas hay alguien de tu equipo.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-3">
              {activo ? <input type="hidden" name="activo" value="on" /> : null}
              <Switch id="bot-activo" checked={activo} onCheckedChange={setActivo} />
              <Label variante="opcion" htmlFor="bot-activo">
                Bot activo
              </Label>
            </div>
            <p className="text-xs text-muted-foreground">Responde en WhatsApp (API de Meta), Instagram y Messenger. En los demás canales no.</p>
            {activo && sinCanalDelBot ? (
              <Nota tono="warn">Hoy no responde: no tenés ninguno de esos canales. Conectá uno en <Link href="/canales" className="font-medium underline">Canales</Link>.</Nota>
            ) : null}
          </div>
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-2 font-mono text-[11px] font-medium tracking-[0.12em] text-muted-foreground uppercase">Horario de atención</legend>
            <p className="text-xs text-muted-foreground">Es el horario de tu equipo. El bot responde siempre, a cualquier hora.</p>
            {DIAS_DEL_BOT.every((d) => cerrados[d]) ? <p className="text-xs text-muted-foreground">Sin días cargados, el bot considera que siempre hay alguien del equipo.</p> : null}
            {DIAS_DEL_BOT.map((dia) => {
              const rangos = bot.horario[dia]?.length ? bot.horario[dia] : [{ desde: "08:00", hasta: "17:00" }];
              return (
                <div key={dia} className="@container flex flex-wrap items-center gap-x-4 gap-y-2">
                  <span className="w-24 text-sm text-ink">{NOMBRE_DEL_DIA[dia]}</span>
                  {rangos.map((rango, i) => (
                    <span key={i} className="flex items-center gap-2">
                      <Input type="time" name={`${dia}_desde`} defaultValue={rango.desde} disabled={cerrados[dia]} aria-label={`${NOMBRE_DEL_DIA[dia]}, desde${rangos.length > 1 ? ` (tramo ${i + 1})` : ""}`} className="w-32" />
                      <span aria-hidden className="text-muted-foreground">
                        a
                      </span>
                      <Input type="time" name={`${dia}_hasta`} defaultValue={rango.hasta} disabled={cerrados[dia]} aria-label={`${NOMBRE_DEL_DIA[dia]}, hasta${rangos.length > 1 ? ` (tramo ${i + 1})` : ""}`} className="w-32" />
                    </span>
                  ))}
                  <span className="flex items-center gap-2">
                    {/* La API entiende un día sin horas como cerrado: el campo `<dia>_cerrado` viaja sólo cuando el día está cerrado. */}
                    {cerrados[dia] ? <input type="hidden" name={`${dia}_cerrado`} value="on" /> : null}
                    <Switch id={`bot-${dia}-abierto`} size="sm" checked={!cerrados[dia]} onCheckedChange={(on) => setCerrados((c) => ({ ...c, [dia]: !on }))} />
                    <Label variante="opcion" htmlFor={`bot-${dia}-abierto`}>
                      Abierto
                    </Label>
                  </span>
                </div>
              );
            })}
          </fieldset>
        </CardContent>
      </Card>

      <Card id="bot-sabe" className="scroll-mt-4">
        <CardHeader>
          <CardTitle>Qué sabe el bot</CardTitle>
          <CardDescription>El rubro, la información de tu negocio y cómo tiene que responder.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <div className="flex flex-wrap items-end gap-3">
            <Campo etiqueta="Rubro" className="w-full max-w-xs">
              <input type="hidden" name="rubro" value={rubro} />
              <Select value={rubro} onValueChange={(v) => setRubro(v as RubroDelBot)}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {RUBROS_DEL_BOT.map((r) => (
                    <SelectItem key={r} value={r}>
                      {NOMBRE_DEL_RUBRO[r]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Campo>
            <Button type="button" variant="outline" aria-expanded={asistente && !!plantilla} onClick={() => setAsistente((a) => !a)} disabled={!plantilla}>
              {asistente && plantilla ? "Cerrar la ayuda" : "Escribir los textos por mí"}
            </Button>
          </div>
          <p className="-mt-2 text-xs text-muted-foreground">El rubro no cambia cómo responde el bot. Sirve para sugerir los textos y los equipos de Ruteo; en Salud, los resúmenes no guardan detalles.</p>
          {asistente && plantilla ? (
            <AsistenteTextosBot key={rubro} conPersonalidad={!!personalidad} plantilla={plantilla} horario={bot.horario} pagos={(pagos ?? []).map((p) => p.nombre)} entregas={entregas} instrucciones={instrucciones} informacion={informacion} alArmar={aplicarTextos} />
          ) : null}
          {previo ? (
            <div role="status" className="flex flex-wrap items-center gap-3">
              <Nota tono="ok">Textos escritos y herramientas actualizadas. Revisalos y tocá «Guardar cambios».</Nota>
              {probar ? <Button type="button" variant="outline" onClick={() => setProbando(true)}>Probar</Button> : null}
              <Button type="button" variant="outline" onClick={deshacerTextos}>Deshacer</Button>
            </div>
          ) : null}
          <Campo etiqueta="Información del negocio" ayuda={`${informacion.length}/${MAX_INFORMACION}`}>
            <Textarea name="informacion" rows={10} maxLength={MAX_INFORMACION} value={informacion} onChange={(e) => setInformacion(e.target.value)} />
          </Campo>
          <Campo etiqueta="Instrucciones para el bot" ayuda={`${instrucciones.length}/${MAX_INSTRUCCIONES}`}>
            <Textarea name="instrucciones" rows={6} maxLength={MAX_INSTRUCCIONES} value={instrucciones} onChange={(e) => setInstrucciones(e.target.value)} />
          </Campo>
        </CardContent>
      </Card>

      {personalidad ? <PersonalidadBot valor={personalidad} alCambiar={setPersonalidad} {...(probar ? { alProbar: () => setProbando(true) } : {})} /> : null}

      {bot.reglas ? <ReglasBot iniciales={bot.reglas} sugeridas={plantilla?.reglas ?? []} equipos={bot.reglas_equipos ?? { ruteo: false, equipos: [] }} rubro={NOMBRE_DEL_RUBRO[rubro]} {...(probar ? { alProbar: () => setProbando(true) } : {})} /> : null}

      <Card id="bot-herramientas" className="scroll-mt-4">
        <CardHeader>
          <CardTitle>Herramientas</CardTitle>
          <CardDescription>Lo que el bot puede hacer por su cuenta, además de conversar.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          {disponibles.length > 0 ? (
            <div role="group" aria-label="Herramientas disponibles" className="flex flex-col gap-4">
              {disponibles.map(interruptor)}
            </div>
          ) : null}
          {sinErp.length > 0 ? (
            <div role="group" aria-label="Herramientas que necesitan el ERP vinculado" className="flex flex-col gap-4">
              <p className="font-mono text-[11px] font-medium tracking-[0.12em] text-muted-foreground uppercase">Necesitan el ERP vinculado</p>
              {sinErp.map(interruptor)}
            </div>
          ) : null}
          {bot.herramientas_disponibles.length === 0 ? <p className="text-sm text-muted-foreground">Todavía no hay herramientas para este bot.</p> : null}
        </CardContent>
      </Card>

      {bot.habilidades_disponibles ? <HabilidadesBot disponibles={bot.habilidades_disponibles} guardadas={bot.habilidades} sinTelefono={sinTelefono} capturaLeads={capturaLeads} error={aviso.campo === "habilidades" ? aviso.error : undefined} enlace={aviso.campo === "habilidades" ? aviso.enlace : undefined} /> : null}

      <Card>
        <CardHeader>
          <CardTitle>Compras</CardTitle>
          <CardDescription>Límites para los pedidos que los clientes hacen por el chat.</CardDescription>
        </CardHeader>
        <CardContent>
          <Campo
            etiqueta="Pedidos por cliente en 24 horas"
            ayuda="Cuando un cliente llega a este número de pedidos por el chat en 24 horas, el bot lo pasa con una persona."
            error={errorTope}
            className="max-w-xs"
          >
            <Input
              type="number"
              inputMode="numeric"
              name="max_pedidos_24h"
              min={MIN_PEDIDOS_24H}
              max={MAX_PEDIDOS_24H}
              step={1}
              value={tope}
              onChange={(e) => {
                setTope(e.target.value);
                setErrorTope(null);
              }}
            />
          </Campo>
        </CardContent>
      </Card>

      {traeFotos ? (
        <Card id="bot-fotos" className="scroll-mt-4">
          <CardHeader>
            <CardTitle>Fotos de productos</CardTitle>
            <CardDescription>Cuántas fotos de productos puede mandar el bot en cada respuesta.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <Campo
              etiqueta="Fotos de productos por respuesta"
              ayuda={`Cada foto es un mensaje más. Te sugerimos ${FOTOS_SUGERIDAS}. Con 0, el bot no manda fotos. Solo rige con «Mostrar productos con imagen» prendida.`}
              error={errorFotos}
              className="max-w-xs"
            >
              <Input
                type="number"
                inputMode="numeric"
                name="max_fotos"
                min={MIN_FOTOS}
                max={MAX_FOTOS}
                step={1}
                value={fotos}
                onChange={(e) => {
                  setFotos(e.target.value);
                  setErrorFotos(null);
                }}
              />
            </Campo>
            {Number(fotos) > 0 && faltaMostrar ? (
              <Nota tono="warn">
                {deFotos.disponible ? "Hoy no manda fotos: prendé «Mostrar productos con imagen» en Herramientas." : "Hoy no manda fotos: «Mostrar productos con imagen» necesita el ERP vinculado con la tienda a la venta."}
              </Nota>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Datos que pide al cliente</CardTitle>
          <CardDescription>Qué le pide el bot a un cliente nuevo antes de tomar su pedido.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <div className="flex items-start gap-3">
            {trae && cedula ? <input type="hidden" name="dc_cedula" value="on" /> : null}
            <Switch id="bot-dc-cedula" checked={cedula} onCheckedChange={setCedula} className="mt-0.5" />
            <div className="min-w-0">
              <Label variante="opcion" htmlFor="bot-dc-cedula">
                Pedir la cédula a todos
              </Label>
              <p className="mt-1 text-xs text-muted-foreground">Si está apagado, el bot la pide solo cuando el cliente quiere factura.</p>
            </div>
          </div>
          <Campo etiqueta="Factura con RUC" ayuda="«Solo si la pide»: el bot ofrece factura cuando el cliente la menciona. «Preguntar siempre»: lo consulta en cada pedido." className="max-w-xs">
            {trae ? <input type="hidden" name="dc_factura" value={factura} /> : null}
            <Select value={factura} onValueChange={(v) => setFactura(v as FacturaDelBot)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {OPCIONES_FACTURA.map((o) => (
                  <SelectItem key={o.valor} value={o.valor}>
                    {o.etiqueta}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Campo>
          <Campo etiqueta="Ubicación para delivery" ayuda="Si es obligatoria, el bot no cierra un pedido a domicilio sin la ubicación. En Instagram y Messenger solo la pide: no frena el pedido." className="max-w-xs">
            {trae ? <input type="hidden" name="dc_ubicacion" value={ubicacion} /> : null}
            <Select value={ubicacion} onValueChange={(v) => setUbicacion(v as UbicacionDelBot)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {OPCIONES_UBICACION.map((o) => (
                  <SelectItem key={o.valor} value={o.valor}>
                    {o.etiqueta}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Campo>
          {ubicacion === "obligatoria" && sinTelefono ? <Nota tono="warn">Hoy no frena ningún pedido: el bot solo atiende por Instagram o Messenger.</Nota> : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Pago en el chat</CardTitle>
          <CardDescription>Cómo le propone el bot pagar el pedido al cliente.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          {pagos === null && avisoSinErp ? (
            <Nota tono="info">{avisoSinErp}</Nota>
          ) : pagos === null ? (
            <Nota tono="bad">No pudimos leer los medios de pago de la tienda.</Nota>
          ) : (
            <>
              <Campo etiqueta="Medio de pago que sugiere el bot" ayuda="El bot lo ofrece primero. El cliente puede elegir otro de los que tiene la tienda." className="max-w-xs">
                {enviaPago ? <input type="hidden" name="pago_medio" value={conservaPago ? (ps.medio_id ?? "") : (pagoMedio ?? "")} /> : null}
                <Select
                  value={pagoMedio ?? NINGUNO}
                  onValueChange={(v) => {
                    setPagoTocado(true);
                    setPagoMedio(v === NINGUNO ? null : v);
                    setPagoMetodo(null);
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NINGUNO}>Ninguno en especial</SelectItem>
                    {pagos.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.nombre}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Campo>
              {conservaPago ? <p className="-mt-3 text-xs text-muted-foreground">El medio guardado ya no está en la tienda.</p> : null}
              {formas.length > 0 ? (
                <Campo etiqueta="Forma de pago online que recomienda" ayuda="Solo aparecen las formas que ese medio ofrece." className="max-w-xs">
                  {enviaPago ? <input type="hidden" name="pago_metodo" value={conservaPago ? (ps.metodo ?? "") : (metodoVigente ?? "")} /> : null}
                  <Select value={metodoVigente ?? SIN_PREFERENCIA} onValueChange={(v) => {
                      setPagoTocado(true);
                      setPagoMetodo(v === SIN_PREFERENCIA ? null : (v as MetodoOnlineDelBot));
                    }}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {formas.map((m) => (
                        <SelectItem key={m} value={m}>
                          {NOMBRE_DEL_METODO[m]}
                        </SelectItem>
                      ))}
                      <SelectItem value={SIN_PREFERENCIA}>Sin preferencia</SelectItem>
                    </SelectContent>
                  </Select>
                </Campo>
              ) : enviaPago ? (
                <input type="hidden" name="pago_metodo" value={conservaPago ? (ps.metodo ?? "") : ""} />
              ) : null}
            </>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-wrap justify-end gap-3">
        {probar ? (
          <Button type="button" variant="outline" onClick={() => setProbando(true)}>
            Probar antes de guardar
          </Button>
        ) : null}
        <BotonEnviar disabled={enviando}>
          {enviando ? "Guardando…" : "Guardar cambios"}
        </BotonEnviar>
      </div>
    </form>
    {probar && probando ? <ProbarBot equipos={bot.reglas_equipos?.ruteo ? bot.reglas_equipos.equipos : []} probar={probar} leerFormulario={() => { const f = document.getElementById(idFormulario); return f instanceof HTMLFormElement ? new FormData(f) : null; }} alCerrar={() => setProbando(false)} /> : null}
    </>
  );
}
