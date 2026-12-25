/**
 * Barrel del kit de UI de conversa-ui (portado del ERP Novasis, UI v2). Las pantallas importan SOLO de acá:
 *   import { PageHeader, Button, DataTable, Campo, Input } from "@/components/ui";
 * Guía: docs/ui.md. Fuente de verdad del diseño: novasispy-erp/docs/ui-standards.md («UI nueva (v2)»).
 */
export { UiNueva } from "./UiNueva";
export { cn } from "./cn";

export * from "./button";
export * from "./card";
export * from "./checkbox";
export * from "./dialog";
export * from "./dropdown-menu";
export * from "./input";
export * from "./label";
export * from "./select";
export * from "./skeleton";
export * from "./switch";
export * from "./tabs";
export * from "./textarea";
export * from "./tooltip";

export { PageHeader } from "./PageHeader";
export { MetricStrip, type Metrica } from "./MetricStrip";
export { BarraListado, type BarraListadoProps, type OpcionPeriodo } from "./BarraListado";
export { DataTable, type Columna, type DireccionOrden, type OrdenTabla, type SeleccionTabla } from "./DataTable";
export { StatusBadge } from "./StatusBadge";
export { Etiqueta } from "./Etiqueta";
export { Nota } from "./Nota";
export { EmptyState } from "./EmptyState";
export { ErrorState } from "./ErrorState";
export { PantallaMensaje } from "./PantallaMensaje";
export { Esqueleto } from "./Esqueleto";
export { CLASES_TONO, type Tono } from "./tonos";
export { Campo } from "./Campo";
export { SeccionFormulario } from "./SeccionFormulario";
export { PaginaFormulario } from "./PaginaFormulario";
export { DialogoConfirmar } from "./DialogoConfirmar";
export { CajaSecreto } from "./CajaSecreto";
export { useHidratado } from "./useHidratado";
export { useAlOcultarse, useRemontarAlOcultarse } from "./useAlOcultarse";
export { BotonEnviar } from "./BotonEnviar";
export { MenuAcciones, type AccionMenu } from "./MenuAcciones";
export { Avatar } from "./Avatar";
export { Tecla } from "./Tecla";
export { useDevolverFoco } from "./useDevolverFoco";
export { Hoja } from "./Hoja";
export { PaletaComandos, type Comando } from "./PaletaComandos";
