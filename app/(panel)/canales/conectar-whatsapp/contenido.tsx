import { ExternalLink } from "lucide-react";
import type { ReactNode } from "react";
import { Button, Nota } from "@/components/ui";
import { PERMISOS_WHATSAPP } from "@/lib/confirma-al-guardar";
import type { Paso } from "@/lib/alta-whatsapp-propia";

/** Lo que dice cada paso que se hace en Meta. Una sola tarea por paso, con el botón que abre la pantalla justa. */
export type ContenidoDePaso = {
  titulo: string;
  porque: string;
  abrir?: { texto: string; href: string };
  hacer: ReactNode[];
  /** Cómo se da cuenta de que ya está. */
  listo: string;
  problemas?: { si: string; entonces: ReactNode }[];
};

const Toca = ({ children }: { children: ReactNode }) => <b className="rounded-md border border-line bg-muted px-1.5 py-0.5 text-[0.95em] font-semibold text-ink">{children}</b>;
const Codigo = ({ children }: { children: ReactNode }) => <span className="font-mono text-[12.5px] break-all select-all">{children}</span>;

export function AbrirEnMeta({ texto, href }: { texto: string; href: string }) {
  return (
    <Button asChild size="lg" className="w-fit">
      <a href={href} target="_blank" rel="noopener noreferrer">
        {texto}
        <ExternalLink aria-hidden />
      </a>
    </Button>
  );
}

export const CONTENIDO: Record<Exclude<Paso, "antes" | "conectar">, ContenidoDePaso> = {
  liberar: {
    titulo: "Sacá el número de la app del celular",
    porque: "Un número no puede estar en la app y conectado acá al mismo tiempo.",
    hacer: [
      <>Avisale a tu equipo. <b>Se borran los chats de ese celular y no se pueden recuperar.</b></>,
      <>Si querés guardar alguno, exportalo antes: abrí el chat, menú, <Toca>Exportar chat</Toca>.</>,
      <>En el celular, dentro de WhatsApp: <Toca>Ajustes</Toca> → <Toca>Cuenta</Toca> → <Toca>Eliminar mi cuenta</Toca>.</>,
      <>Escribí el número y confirmá. No alcanza con desinstalar la app.</>,
    ],
    listo: "Al abrir WhatsApp en ese celular te pide registrar un número.",
    problemas: [{ si: "No quiero perder los chats", entonces: "Usá otro número para empezar. Un chip nuevo sirve, y también una línea fija que reciba llamadas." }],
  },
  negocio: {
    titulo: "Tené tu negocio en Meta",
    porque: "Es la carpeta de Meta donde va a vivir tu número. Queda a tu nombre, no al nuestro.",
    abrir: { texto: "Abrir Meta Business", href: "https://business.facebook.com/" },
    hacer: [
      <>Entrá con tu cuenta de Facebook.</>,
      <>Si ya ves el nombre de tu negocio arriba a la izquierda, está hecho: seguí al próximo paso.</>,
      <>Si no, creá un portafolio comercial con el nombre del negocio, tu nombre y tu correo.</>,
      <>Meta te manda un correo: abrilo y confirmá.</>,
    ],
    listo: "Ves el nombre de tu negocio arriba a la izquierda.",
    problemas: [{ si: "Veo varios negocios", entonces: "Elegí uno y usá siempre el mismo en todos los pasos que siguen. Es el error más común." }],
  },
  app: {
    titulo: "Creá una aplicación de WhatsApp",
    porque: "No hay que programar nada: es el permiso que nos deja mandar y recibir tus mensajes.",
    abrir: { texto: "Abrir Meta para desarrolladores", href: "https://developers.facebook.com/apps" },
    hacer: [
      <>Si es tu primera vez, Meta te pide registrarte: aceptá y confirmá tu teléfono.</>,
      <>Tocá <Toca>Crear app</Toca>. Nombre: el de tu negocio. Correo: el tuyo.</>,
      <>Cuando pregunte para qué la vas a usar, elegí <Toca>Conectar con clientes a través de WhatsApp</Toca>.</>,
      <>Elegí el negocio del paso anterior, tocá <Toca>Siguiente</Toca> hasta el final y <Toca>Crear app</Toca>.</>,
      <>Se abre el panel de la aplicación. Tocá <Toca>Empezar a usar la API</Toca> y, si te pide una cuenta de WhatsApp Business, creala ahí.</>,
    ],
    listo: "Ves el panel de tu aplicación, con WhatsApp en el menú.",
  },
  numero: {
    titulo: "Agregá tu número",
    porque: "Meta te manda un código para comprobar que es tuyo.",
    abrir: { texto: "Abrir mis números en Meta", href: "https://business.facebook.com/latest/whatsapp_manager/phone-numbers/" },
    hacer: [
      <>Fijate arriba a la izquierda que esté elegido tu negocio.</>,
      <>Tocá <Toca>Agregar número de teléfono</Toca>.</>,
      <>Nombre para mostrar: el de tu negocio, tal como lo conocen tus clientes.</>,
      <>Escribí el número con el código del país y elegí recibir el código por <b>SMS</b> o por <b>llamada</b>.</>,
      <>Cargá el código que te llega.</>,
    ],
    listo: "El número aparece en la lista. Si dice «Pendiente» o «Sin conexión», está bien: lo activamos nosotros al final.",
    problemas: [
      { si: "Dice que el número ya está en uso", entonces: "Sigue en la app de WhatsApp de algún celular. Volvé al primer paso, elegí «Ya lo uso en WhatsApp» y borrá esa cuenta." },
      { si: "No me llega el código", entonces: "Esperá unos minutos y pedilo por llamada. No insistas muchas veces seguidas: Meta lo frena." },
      { si: "Me rechazan el nombre", entonces: "Usá el nombre real del negocio, sin adornos ni palabras genéricas como «Ventas» solas." },
    ],
  },
  publicar: {
    titulo: "Publicá la aplicación",
    porque: "Sin publicar, Meta puede no pasarnos los mensajes de tus clientes.",
    abrir: { texto: "Abrir mis aplicaciones", href: "https://developers.facebook.com/apps" },
    hacer: [
      <>Entrá a tu aplicación y abrí <Toca>Configuración de la app</Toca> → <Toca>Básica</Toca>.</>,
      <>Completá lo que marque como obligatorio: ícono, categoría y la dirección de tu <b>política de privacidad</b>.</>,
      <>Guardá y, en el menú de la izquierda, tocá <Toca>Publicar</Toca>.</>,
    ],
    listo: "Arriba, tu aplicación figura como publicada.",
    problemas: [{ si: "No tengo política de privacidad", entonces: "Es una página de tu sitio que explica qué hacés con los datos de tus clientes. Si no tenés una, escribinos y te ayudamos a armarla." }],
  },
  acceso: {
    titulo: "Generá el identificador de acceso",
    porque: "Es la llave que nos deja usar tu número. La vas a pegar al final.",
    abrir: { texto: "Abrir usuarios del sistema", href: "https://business.facebook.com/latest/settings/system_users" },
    hacer: [
      <>Fijate arriba a la izquierda que esté elegido tu negocio.</>,
      <>Tocá <Toca>Añadir</Toca> y creá un usuario con rol de administrador. Nombre: «Novasis Conecta».</>,
      <>
        Con ese usuario elegido, tocá <Toca>⋯</Toca> → <Toca>Asignar activos</Toca> y marcá con <b>acceso total</b> estas tres cosas:
        <ul className="mt-1.5 flex list-disc flex-col gap-1 pl-5">
          <li>tu <b>aplicación</b>;</li>
          <li>tu cuenta en <b>Cuentas de WhatsApp</b>;</li>
          <li>tu cuenta en <b>Cuentas de mensajes</b> (a veces dice «Messaging accounts»).</li>
        </ul>
      </>,
      <>Tocá <Toca>Generar identificador</Toca>, elegí tu aplicación y, en caducidad, <Toca>Nunca</Toca>.</>,
      <>Marcá estos dos permisos: <Codigo>{PERMISOS_WHATSAPP[0]}</Codigo> y <Codigo>{PERMISOS_WHATSAPP[1]}</Codigo>.</>,
      <>Copialo y pegalo acá abajo. <b>Meta lo muestra una sola vez.</b></>,
    ],
    listo: "Tenés un texto largo que empieza con «EAA».",
    problemas: [
      { si: "No aparece mi aplicación o mi cuenta", entonces: "Están en otro negocio. Cambialo arriba a la izquierda." },
      { si: "Lo perdí antes de pegarlo", entonces: "No pasa nada: generá otro igual." },
    ],
  },
  clave: {
    titulo: "Copiá la clave secreta",
    porque: "Con ella comprobamos que los mensajes que llegan son de verdad de Meta.",
    abrir: { texto: "Abrir mis aplicaciones", href: "https://developers.facebook.com/apps" },
    hacer: [
      <>Entrá a <b>la misma aplicación</b> que elegiste en el paso anterior.</>,
      <>Abrí <Toca>Configuración de la app</Toca> → <Toca>Básica</Toca>.</>,
      <>En <b>Clave secreta de la app</b> tocá <Toca>Mostrar</Toca>. Meta te pide tu contraseña de Facebook.</>,
      <>Copiala y pegala acá abajo.</>,
    ],
    listo: "Tenés un texto de letras y números, mucho más corto que el anterior.",
  },
};

export function CuerpoDePaso({ c }: { c: ContenidoDePaso }) {
  return (
    <div className="flex flex-col gap-4">
      {c.abrir ? <AbrirEnMeta {...c.abrir} /> : null}
      <ol className="flex list-none flex-col gap-3 p-0">
        {c.hacer.map((h, i) => (
          <li key={i} className="grid grid-cols-[1.75rem_1fr] items-start gap-2 text-[14.5px] leading-relaxed">
            <span aria-hidden className="grid size-6 place-items-center rounded-full bg-primary/12 font-mono text-xs font-semibold text-primary">{i + 1}</span>
            <div>{h}</div>
          </li>
        ))}
      </ol>
      <Nota tono="ok"><b>Sabés que está listo cuando:</b> {c.listo}</Nota>
      {c.problemas ? (
        <div className="flex flex-col gap-1.5">
          <h3 className="text-sm font-semibold">¿Te trabaste?</h3>
          {c.problemas.map((p) => (
            <details key={p.si} className="rounded-lg border border-line px-3 py-2 text-[13.5px]">
              <summary className="cursor-pointer rounded font-medium outline-none focus-visible:ring-2 focus-visible:ring-primary/30">{p.si}</summary>
              <p className="mt-1.5 text-muted-foreground">{p.entonces}</p>
            </details>
          ))}
        </div>
      ) : null}
    </div>
  );
}
