# Pruebas automáticas

## Teclado estilo Eternum (`teclado/`)

Prueba Esc, Esc Esc, Fin, F8, Enter, el menú principal, los carteles de
confirmación y las flechas de Informes, en Remito rápido, Cobranza, Nuevo
pedido y Nota de crédito, con datos cargados y el cursor en cada campo.

```
node pruebas/teclado/prueba_teclado.mjs
```

- Necesita Node 22 o más nuevo y Chrome (o Edge) instalado. Si Chrome está en
  otro lugar, indicarlo con la variable `CHROME`.
- Levanta su propio servidor y su Chrome invisible: no hace falta tener nada
  corriendo.
- **No se loguea ni graba nada en la base.** Simula un usuario de compu con un
  cliente y un producto de prueba que existen solo en memoria.
- Muestra ✅/❌ por cada caso y termina con error si alguno falla.

Correrla después de cualquier cambio en `js/teclado.js`, en los formularios de
carga o en el manejo de teclas de una pantalla.

## Devoluciones (nota de crédito) y carga con teclado (`teclado/prueba_devoluciones.mjs`)

```
node pruebas/teclado/prueba_devoluciones.mjs
```

- Arma en memoria un remito de prueba: producto vendido a $100 con 10% de
  descuento hace 20 días, con precio actual $120. La devolución tiene que
  salir a **$90**.
- Prueba los dos caminos (desde la factura y sin factura), el tope de lo
  vendido menos lo ya devuelto, la búsqueda por N° de rendición / carga, la
  entrada desde Rendición y Cobranza, el scroll de la ventana y la celu.
- También prueba la carga con teclado de Nuevo pedido, Cobranza y Remito
  rápido (listas de nombres con ↑ ↓ Enter).
- Llega hasta el cartel de grabar (F10) pero **no graba nada**.

Correrla después de tocar Nota de crédito, Registrar devolución (celu) o los
formularios de carga.
