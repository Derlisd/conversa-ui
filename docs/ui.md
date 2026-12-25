# Cómo armar una pantalla

La fuente de verdad es la guía del ERP: `novasispy-erp/docs/ui-standards.md`, sección «UI nueva (v2)» (incluye el
«Checklist de PR (UI nueva)», que acá vale como criterio de revisión). Este archivo es el resumen para conversa-ui.

## El kit

Todo sale de un solo barrel: `import { PageHeader, Button, DataTable, Campo, Input } from "@/components/ui"`.
Está portado del ERP (Tailwind v4 + radix-ui + cva + lucide). Nada de CSS modules ni estilos propios en pantallas nuevas.
El marco (barra lateral y encabezado) lo pone el layout de cada área (`components/shell/`); `UiNueva` ya envuelve toda la app.
Los colores salen de clases de token (`bg-surface`, `text-ink`, `text-muted-foreground`, `border-line`, `bg-primary`,
`bg-{ok,warn,bad,info}-soft text-{ok,warn,bad,info}-ink`), nunca un hex. Íconos: `lucide-react`. Textos en español directo.

## Anatomía por tipo de pantalla

- **Listado**: `PageHeader` (eyebrow, título, acción principal a la derecha) → `MetricStrip densa` (si hay indicadores) →
  `DataTable` con `BarraListado` en `barra`. Cada columna con `prioridad`; los números con `alinear: "derecha"`.
- **Formulario**: `PaginaFormulario` (volver, título, acciones; la principal va última) → una `SeccionFormulario` por grupo →
  un `Campo etiqueta ayuda error requerido` por dato, con `Input` / `Select` / `Textarea` / `Switch` adentro.
  Cancelar es `Button variant="outline"`. El error de cada dato va en su `Campo`.
- **Configuración**: `PageHeader` y una `Card` (o `SeccionFormulario`) por grupo de opciones; los interruptores van con
  `Switch` + `Label variante="opcion"`.
- **Detalle**: `PageHeader` con el nombre como título y el estado como `StatusBadge`/`Etiqueta`; `Tabs` para las secciones.
- **Mensaje a pantalla**: `PantallaMensaje` (404, sin acceso) y `ErrorState como="h1"` (error de lectura).

### Desvíos de la anatomía (a propósito)

- **Entregas**: los filtros son un `nav` de botones (cambian de vista y de URL), no una `BarraListado`.
- **Consumo**: la lista es un `DataTable` con `BarraListado` (sin `MetricStrip`); la ficha de UNA empresa (`?empresa=`) sigue siendo una tarjeta con su barra y el formulario del techo.
- **Hoy**: `MetricStrip densa` (conteos) → `DataTable` de empresas (columna «Atención») → detalle de alertas debajo (`<details>` plegado con más de 6 empresas); el único `h1` sigue siendo el de `PageHeader`.
- **Filas con varias acciones** (personas, equipo): la principal a la vista y el resto en `MenuAcciones` («Más acciones»); los diálogos viven fuera del menú. Antes de hidratar se ofrecen los formularios `<details>` de siempre.

## Reglas

1. **Etiqueta arriba** del control (la pone `Campo`), nunca flotante ni como placeholder.
2. **Tres estados** en toda vista con datos: carga (`Esqueleto.Tabla|Tarjetas|Formulario`, nunca un spinner de pantalla),
   vacío (`EmptyState`: por qué, y la acción siguiente) y error (`ErrorState`, con Reintentar). `DataTable` y
   `MetricStrip` los traen: pasarles `cargando`, `error`, `onReintentar` y `vacio`.
3. **Confirmaciones** con `DialogoConfirmar` / `Dialog`; nunca `window.confirm`. Ayuda breve con `Tooltip`, no `title`.
4. **Responsive por contenedor** (`@container`, `auto-fill + minmax`); los `@media` de viewport son sólo del marco.
   Sin `100vh` (usar `dvh`) y sin scroll horizontal de página.
5. **Sin mayúsculas a mano**: el estilo eyebrow (mono, mayúsculas) ya lo trae `Label`/`PageHeader`.
6. Un solo `h1` por pantalla (el de `PageHeader`/`PaginaFormulario`). Botones de sólo ícono con `aria-label`.
7. Los componentes del kit con estado o eventos son Client Components (`"use client"`); una pantalla servidor los usa tal cual,
   pero no puede pasarles funciones. Las server actions siguen yendo en `<form action>` o `useActionState`.
8. Un componente nuevo que falte se agrega a `components/ui/` (con su test) y al barrel; no se arma ad hoc en la pantalla.

Piezas de trabajo continuo:

- `Avatar` (`nombre`, `tamano="sm"|"md"`): iniciales de una persona; sin nombre, un ícono.
- `Tecla`: un atajo escrito como `<kbd>`.
- `Hoja` (`abierta`, `onCambio`, `titulo`, `lado`): cajón lateral para lo que en el celular no entra al costado.
- `PaletaComandos` (`abierta`, `onCambio`, `comandos`, `onBuscar`): paleta con comandos fijos y búsqueda remota; el atajo que la abre lo pone la pantalla.

Fuera del barrel (se importan por ruta relativa dentro del kit): `Badge`, `Popover`, `BotonIcono`, `tonoDeColorMui`,
`useMostrarCarga`, `usePortalUiNueva`. Sin uso hoy en `app/` pero documentados como API: `Tabs`, `MetricStrip`, `BarraListado`,
`StatusBadge` (los pide la anatomía de arriba); `DropdownMenu` y `Checkbox` los usa `DataTable` (menú de columnas, selección).

Tests del kit: `components/ui/*.test.tsx` (jsdom por docblock; `pnpm test`).
