"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Button, Campo, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Label, Nota, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Switch, Textarea } from "@/components/ui";
import { type EquiposParaReglas, MAX_CUANDO, MAX_PREGUNTAR, MAX_REGLAS, MAX_TEXTO_REGLA, REGLA_NUEVA, type ReglaDelBot, type ReglaSugerida, sugeridasQueFaltan } from "@/lib/reglas-bot";

/** Radix Select no admite valor vacío. */
const SIN_EQUIPO = "__sin_equipo__";

/** Las reglas propias. Los campos no llevan `name`: la lista entera viaja en el campo oculto `reglas`. */
export function ReglasBot({ iniciales, sugeridas, equipos, rubro, alProbar }: { iniciales: ReglaDelBot[]; sugeridas: ReglaSugerida[]; equipos: EquiposParaReglas; rubro: string; alProbar?: () => void }) {
  const [reglas, setReglas] = useState(() => iniciales.map((r, id) => ({ ...r, id })));
  const proximo = useRef(iniciales.length);
  const cambiar = (id: number, c: Partial<ReglaDelBot>) => setReglas((l) => l.map((r) => (r.id === id ? { ...r, ...c } : r)));
  const agregar = (r: ReglaDelBot) => {
    const id = proximo.current++;
    setReglas((l) => [...l, { ...r, id }]);
  };
  const mover = (i: number, a: number) =>
    setReglas((l) => {
      const n = [...l];
      [n[i], n[a]] = [n[a], n[i]];
      return n;
    });
  const faltan = sugeridasQueFaltan(sugeridas, reglas, equipos);
  const lleno = reglas.length >= MAX_REGLAS;
  // Enter guardaría todo el formulario.
  const sinEnter = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") e.preventDefault();
  };
  return (
    <Card id="bot-reglas" className="scroll-mt-4">
      <CardHeader>
        <CardTitle>Reglas</CardTitle>
        <CardDescription>«Cuando el cliente… el bot…». Mandan sobre las instrucciones. Si se cumplen varias, vale la primera.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <input type="hidden" name="reglas" value={JSON.stringify(reglas.map((r) => ({ cuando: r.cuando, accion: r.accion, texto: r.texto, preguntar: r.preguntar, equipo: r.equipo, activa: r.activa })))} />
        {reglas.length === 0 ? <p className="text-sm text-muted-foreground">Todavía no hay reglas: el bot sigue solo tus instrucciones.</p> : null}
        {reglas.length > 0 ? (
          <ol className="flex flex-col gap-4">
            {reglas.map((r, i) => {
              const persona = r.accion === "PERSONA";
              const perdido = r.equipo !== null && !equipos.equipos.some((e) => e.clave === r.equipo);
              return (
                <li key={r.id} aria-label={`Regla ${i + 1}`} className="flex flex-col gap-4 rounded-xl border border-line p-4">
                  <div className="flex items-center gap-3">
                    <Switch id={`regla-${r.id}`} checked={r.activa} onCheckedChange={(activa) => cambiar(r.id, { activa })} />
                    <Label variante="opcion" htmlFor={`regla-${r.id}`} className="min-w-0 flex-1">
                      Regla {i + 1}{r.activa ? "" : " (apagada)"}
                    </Label>
                    <Button type="button" variant="ghost" size="icon-sm" aria-label={`Subir la regla ${i + 1}`} disabled={i === 0} onClick={() => mover(i, i - 1)}><ArrowUp aria-hidden /></Button>
                    <Button type="button" variant="ghost" size="icon-sm" aria-label={`Bajar la regla ${i + 1}`} disabled={i === reglas.length - 1} onClick={() => mover(i, i + 1)}><ArrowDown aria-hidden /></Button>
                    <Button type="button" variant="ghost" size="icon-sm" aria-label={`Quitar la regla ${i + 1}`} onClick={() => setReglas((l) => l.filter((x) => x.id !== r.id))}><Trash2 aria-hidden /></Button>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Campo etiqueta="Cuando el cliente…">
                      <Input value={r.cuando} maxLength={MAX_CUANDO} placeholder="Ej.: pide factura con RUC" onChange={(e) => cambiar(r.id, { cuando: e.target.value })} onKeyDown={sinEnter} />
                    </Campo>
                    <Campo etiqueta="El bot…">
                      <Select value={r.accion} onValueChange={(v) => cambiar(r.id, { accion: v as ReglaDelBot["accion"] })}>
                        <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="RESPONDER">Responde él mismo</SelectItem>
                          <SelectItem value="PERSONA">Lo pasa a una persona</SelectItem>
                        </SelectContent>
                      </Select>
                    </Campo>
                  </div>
                  {persona ? (
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Campo etiqueta="Antes le pregunta (opcional)">
                        <Input value={r.preguntar} maxLength={MAX_PREGUNTAR} placeholder="Ej.: qué pasó y el número de pedido" onChange={(e) => cambiar(r.id, { preguntar: e.target.value })} onKeyDown={sinEnter} />
                      </Campo>
                      <Campo etiqueta="Equipo que lo atiende">
                        <Select value={r.equipo ?? SIN_EQUIPO} onValueChange={(v) => cambiar(r.id, { equipo: v === SIN_EQUIPO ? null : v })}>
                          <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value={SIN_EQUIPO}>El que decida el ruteo</SelectItem>
                            {equipos.equipos.map((e) => <SelectItem key={e.clave} value={e.clave}>{e.nombre}</SelectItem>)}
                            {perdido ? <SelectItem value={r.equipo as string}>{r.equipo} (ya no existe)</SelectItem> : null}
                          </SelectContent>
                        </Select>
                      </Campo>
                    </div>
                  ) : null}
                  <Campo etiqueta={persona ? "Al pasarlo le dice (opcional)" : "Qué tiene que hacer o decir"} ayuda={persona ? "Sale tal cual, y después el aviso de que lo atiende una persona." : undefined}>
                    <Textarea rows={2} value={r.texto} maxLength={MAX_TEXTO_REGLA} placeholder={persona ? "Ej.: Lamentamos lo que pasó y lo vamos a revisar." : "Ej.: Pedile el RUC y la razón social antes de cerrar el pedido."} onChange={(e) => cambiar(r.id, { texto: e.target.value })} />
                  </Campo>
                  {persona && perdido ? <Nota tono="warn">El equipo de esta regla ya no existe: elegí otro.</Nota> : null}
                  {persona && r.equipo !== null && !perdido && !equipos.ruteo ? (
                    <Nota tono="warn">El equipo todavía no tiene efecto: activá el reparto por equipo en <Link href="/ruteo" className="font-medium underline">Ruteo</Link>.</Nota>
                  ) : null}
                </li>
              );
            })}
          </ol>
        ) : null}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="outline" disabled={lleno} onClick={() => agregar(REGLA_NUEVA)}><Plus aria-hidden />Agregar una regla</Button>
          {alProbar && reglas.length > 0 ? <Button type="button" variant="outline" onClick={alProbar}>Probar</Button> : null}
          {lleno ? <p className="text-xs text-muted-foreground">Llegaste al máximo de {MAX_REGLAS} reglas.</p> : null}
        </div>
        {faltan.length > 0 && !lleno ? (
          <div role="group" aria-label="Reglas sugeridas" className="flex flex-col gap-3">
            <p className="font-mono text-[11px] font-medium tracking-[0.12em] text-muted-foreground uppercase">Sugeridas para {rubro}</p>
            <div className="flex flex-wrap gap-2">
              {faltan.map((s) => (
                <Button key={s.cuando} type="button" variant="outline" size="sm" className="h-auto max-w-full shrink py-1.5 text-left whitespace-normal" onClick={() => agregar(s)}>
                  <Plus aria-hidden />Cuando {s.cuando}
                </Button>
              ))}
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
