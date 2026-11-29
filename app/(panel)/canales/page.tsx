import { connection } from "next/server";
import { ChipCanal } from "@/componentes/chip-canal";
import { formatearFecha } from "@/lib/formato";
import { etiquetaDeClave } from "@/lib/credenciales";
import { leerMisCanales, type CanalDelPanel } from "@/lib/panel";
import panel from "../panel.module.css";
import estilos from "./canales.module.css";
import { RenovarCredenciales } from "./renovar";

export const metadata = { title: "Canales — Conversa" };

const TIPO: Record<string, string> = { WHATSAPP: "WhatsApp", SMS: "SMS", EMAIL: "Email", WEBHOOK: "Webhook" };
const PROVEEDOR: Record<string, string> = {
  META_CLOUD: "Meta",
  EVOLUTION_CLOUD: "Evolution Cloud",
  EVOLUTION_BAILEYS: "Evolution",
  TWILIO_SMS: "Twilio",
  SMTP: "SMTP",
};

/** Lo que la persona puede hacer con SUS credenciales, dicho antes de que lo intente. */
function Renovacion({ canal }: { canal: CanalDelPanel }) {
  if (canal.credencial_modo === "PLATAFORMA") {
    return <p className={estilos.nota}>Las credenciales de este canal las administra Conversa: no hay nada que renovar desde acá.</p>;
  }
  if (!canal.renovable) {
    return (
      <p className={estilos.nota}>
        Las credenciales de este canal las renueva el equipo de Conversa: escribinos y las cambiamos. Hay que cambiarlas todas juntas (
        {canal.credenciales_requeridas.map(etiquetaDeClave).join(", ")}).
      </p>
    );
  }
  return <RenovarCredenciales canalId={canal.id} claves={canal.credenciales_requeridas} />;
}

/**
 * Los canales de MI empresa, con el estado que midió la sonda (el mismo chip que ve el operador). Una sola lectura
 * (`GET /mi-empresa/canales`): ninguna credencial viaja en ella, y la empresa la pone la sesión, no la URL.
 */
export default async function Canales() {
  await connection();
  const canales = await leerMisCanales();
  return (
    <>
      <h1 className={panel.titulo}>Canales</h1>
      <p className={panel.sub}>Por dónde habla tu empresa, y cómo está cada uno según lo último que medimos.</p>
      {canales.length === 0 ? (
        <p className={estilos.vacio}>Tu empresa todavía no tiene ningún canal.</p>
      ) : (
        <ul className={estilos.lista} aria-label="Canales">
          {canales.map((c) => (
            <li key={c.id} className={estilos.ficha}>
              <div className={estilos.cabeza}>
                <h2>{PROVEEDOR[c.proveedor] ?? c.proveedor}</h2>
                <span className={estilos.tipo}>{TIPO[c.tipo] ?? c.tipo}</span>
                <ChipCanal tipo={c.tipo} fallando={c.fallando} chequeo={c.chequeo} />
              </div>
              {c.fallando ? <p className={estilos.falla}>Este canal tiene mensajes fallidos en las últimas 24 horas.</p> : null}
              <dl className={estilos.datos}>
                <div>
                  <dt>Identificador</dt>
                  <dd className={estilos.mono}>{c.identificador}</dd>
                </div>
                <div>
                  <dt>Medido</dt>
                  <dd className={estilos.mono}>{c.chequeo.en ? formatearFecha(c.chequeo.en) : "nunca"}</dd>
                </div>
                {c.recibe_entrantes ? (
                  <div>
                    <dt>Último mensaje recibido</dt>
                    <dd className={estilos.mono}>{c.ultimo_entrante_en ? formatearFecha(c.ultimo_entrante_en) : "ninguno todavía"}</dd>
                  </div>
                ) : null}
                <div>
                  <dt>Alta</dt>
                  <dd className={estilos.mono}>{formatearFecha(c.creado_en)}</dd>
                </div>
              </dl>
              <div className={estilos.acciones}>
                <Renovacion canal={c} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
