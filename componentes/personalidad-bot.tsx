"use client";

import { Button, Campo, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Nota, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui";
import { charlaDeEjemplo, conEmoji, despedidaSugerida, EMOJIS_DEL_BOT, LARGOS_DEL_BOT, MAX_FRASE_BOT, MAX_NOMBRE_BOT, type PersonalidadDelBot, saludoSugerido, TRATOS_DEL_BOT } from "@/lib/personalidad-bot";

/** Cómo suena el bot, con una charla de muestra al lado. Viaja en un solo campo oculto (`personalidad`). */
export function PersonalidadBot({ valor, alCambiar, alProbar }: { valor: PersonalidadDelBot; alCambiar: (p: PersonalidadDelBot) => void; alProbar?: () => void }) {
  const poner = (cambio: Partial<PersonalidadDelBot>) => alCambiar({ ...valor, ...cambio });
  const seContradice = valor.emojis === "NO" && conEmoji(`${valor.saludo}${valor.despedida}`);
  const frase = (clave: "saludo" | "despedida", etiqueta: string, ayuda: string, sugerida: string) => (
    <div className="flex flex-col items-start gap-2">
      <Campo etiqueta={etiqueta} ayuda={ayuda} className="w-full">
        <Input value={valor[clave]} maxLength={MAX_FRASE_BOT} placeholder={`Ej.: ${sugerida}`} onChange={(e) => poner({ [clave]: e.target.value })} onKeyDown={sinEnviar} />
      </Campo>
      {valor[clave] ? null : (
        <Button type="button" variant="outline" size="sm" aria-label={`Usar el ejemplo de ${clave}`} onClick={() => poner({ [clave]: sugerida })}>
          Usar el ejemplo
        </Button>
      )}
    </div>
  );
  return (
    <Card>
      <CardHeader>
        <CardTitle>Personalidad</CardTitle>
        <CardDescription>Cómo suena el bot cuando les escribe a tus clientes.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <input type="hidden" name="personalidad" value={JSON.stringify(valor)} />
        <div className="flex min-w-0 flex-col gap-5">
          <Campo etiqueta="Nombre del bot" ayuda="Si le preguntan, siempre dice que es un asistente virtual." className="w-full max-w-xs">
            <Input value={valor.nombre} maxLength={MAX_NOMBRE_BOT} placeholder="Ej.: Sofi" autoComplete="off" onChange={(e) => poner({ nombre: e.target.value })} onKeyDown={sinEnviar} />
          </Campo>
          <div className="grid gap-4 sm:grid-cols-2">
            <Elegir etiqueta="Trato" valor={valor.trato ?? "VOS"} opciones={TRATOS_DEL_BOT} alElegir={(trato) => poner({ trato })} />
            <Elegir etiqueta="Respuestas" valor={valor.largo} opciones={LARGOS_DEL_BOT} alElegir={(largo) => poner({ largo })} />
            <Elegir etiqueta="Emojis" valor={valor.emojis} opciones={EMOJIS_DEL_BOT} alElegir={(emojis) => poner({ emojis })} />
          </div>
          {frase("saludo", "Saludo", "Empieza así el primer mensaje de cada charla.", saludoSugerido(valor))}
          {frase("despedida", "Despedida", "Cierra así cuando el cliente se despide.", despedidaSugerida(valor))}
          {seContradice ? <Nota tono="warn">Elegiste no usar emojis: los del saludo y la despedida no se van a mandar.</Nota> : null}
        </div>
        <div className="flex min-w-0 flex-col gap-3 self-start rounded-xl border border-line bg-muted/40 p-4">
          <p className="text-xs text-muted-foreground">Ejemplo con lo que elegiste. No usa datos de tu negocio.</p>
          <div role="group" aria-label="Ejemplo de charla" className="flex flex-col gap-2">
            {charlaDeEjemplo(valor).map((b, i) => (
              <p key={i} className={b.de === "cliente" ? "max-w-[85%] self-end rounded-xl bg-primary px-3 py-2 text-sm text-primary-foreground [overflow-wrap:anywhere]" : "max-w-[90%] self-start rounded-xl border border-line bg-card px-3 py-2 text-sm [overflow-wrap:anywhere]"}>
                {b.texto}
              </p>
            ))}
          </div>
          {alProbar ? (
            <Button type="button" variant="outline" size="sm" className="self-start" onClick={alProbar}>
              Probar con la IA
            </Button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}

/** Enter en un campo guardaría todo el formulario. */
const sinEnviar = (e: React.KeyboardEvent) => {
  if (e.key === "Enter") e.preventDefault();
};

function Elegir<T extends string>({ etiqueta, valor, opciones, alElegir }: { etiqueta: string; valor: T; opciones: { valor: T; etiqueta: string }[]; alElegir: (v: T) => void }) {
  return (
    <Campo etiqueta={etiqueta}>
      <Select value={valor} onValueChange={(v) => alElegir(v as T)}>
        <SelectTrigger className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {opciones.map((o) => (
            <SelectItem key={o.valor} value={o.valor}>
              {o.etiqueta}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Campo>
  );
}
