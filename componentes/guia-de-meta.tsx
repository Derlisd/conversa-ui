import { ExternalLink } from "lucide-react";
import { PERMISOS_WHATSAPP } from "@/lib/confirma-al-guardar";
import type { GuiaMeta } from "@/lib/error-de-renovacion";

const ENLACE = "inline-flex items-center gap-1 rounded font-semibold text-primary underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-primary/30";
const USUARIOS_DEL_SISTEMA = "https://business.facebook.com/latest/settings/system_users";
const APLICACIONES = "https://developers.facebook.com/apps";

function Afuera({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={ENLACE}>
      {children}
      <ExternalLink aria-hidden className="size-3.5" />
    </a>
  );
}

/** Dónde se toca cada cosa en Meta para sacar el identificador de acceso de un número. Con un error de permisos se abre sola en lo que falta. */
export function GuiaDeMeta({ guia }: { guia?: GuiaMeta }) {
  const asignar = guia?.paso === "asignar";
  return (
    <details open={guia !== undefined} className="rounded-md border border-line bg-surface px-4 py-3 text-[13px]">
      <summary className="cursor-pointer rounded font-semibold outline-none focus-visible:ring-2 focus-visible:ring-primary/30">
        {asignar ? "Cómo asignar la cuenta en Meta, paso a paso" : "Cómo generar el identificador en Meta, paso a paso"}
      </summary>
      <ol className="mt-3 flex list-decimal flex-col gap-2.5 pl-5">
        <li>
          Abrí <Afuera href={USUARIOS_DEL_SISTEMA}>Usuarios del sistema</Afuera>. Fijate arriba a la izquierda que el portafolio sea el que tiene este número.
        </li>
        <li>
          En la lista tocá {asignar ? "el usuario con el que generaste el identificador" : "el usuario que usás para WhatsApp; si no hay ninguno, crealo con «Añadir»"}.
        </li>
        <li>
          Arriba a la derecha, al lado de «Revocar identificadores», tocá <b>⋯</b> y después <b>Asignar activos</b>.{asignar ? null : " Si ya tiene la cuenta y la aplicación asignadas, seguí de largo."}
        </li>
        <li>
          Marcá la cuenta de este número en <b>los dos lugares</b>, con acceso total. Meta las separó y hacen falta las dos:
          <ul className="mt-1.5 flex list-disc flex-col gap-1 pl-5">
            <li>
              <b>Cuentas de WhatsApp</b>: para usar el número.
            </li>
            <li>
              <b>Messaging accounts</b> (Cuentas de mensajes), en «Linked accounts» o «Standalone accounts»: para recibir los mensajes y usar plantillas
              {guia?.cuenta ? <>. Es la <b className="select-all font-mono">{guia.cuenta}</b></> : null}.
            </li>
          </ul>
          La de un número de prueba suele llamarse «Test WhatsApp Account».
        </li>
        <li>
          Tocá <b>Generar identificador</b>, elegí la aplicación que ya usa este canal, caducidad <b>Nunca</b>, y marcá{" "}
          <span className="break-all font-mono">{PERMISOS_WHATSAPP[0]}</span> y <span className="break-all font-mono">{PERMISOS_WHATSAPP[1]}</span>.
        </li>
        <li>Copialo, pegalo acá abajo y guardá.</li>
      </ol>
      <p className="mt-3 text-muted-foreground">
        ¿La cuenta no aparece? Está en otro portafolio: cambialo arriba a la izquierda. ¿Es solo para probar hoy? En{" "}
        <Afuera href={APLICACIONES}>tus aplicaciones</Afuera> abrí la tuya, entrá a WhatsApp → Configuración de la API y tocá «Generar identificador de acceso»: es temporal.
      </p>
    </details>
  );
}
