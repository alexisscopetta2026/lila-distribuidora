# Pruebas automáticas

## Probar a mano en la compu, sin publicar (`servidor.mjs`)

```
node pruebas/servidor.mjs
```

Abre la app de esta carpeta en `http://localhost:8080/lila-distribuidora/`.
**Usa la base real**: lo que se graba, queda grabado.

## Varias pestañas (`pestanas/prueba_pestanas.mjs`)

```
node pruebas/pestanas/prueba_pestanas.mjs
```

- Abre pestañas de verdad en un Chrome invisible, contra una **base simulada**
  en memoria (`laboratorio.mjs`): nunca llega a la base real.
- En la compu cada pestaña trabaja con ventanas internas: la prueba hace todo
  adentro de la ventana a la vista (`p.w`, `p.wHasta`, `p.wLista` del
  laboratorio).
- Prueba direcciones y F5, Atrás / Adelante, Ctrl+clic, ruedita y F9, avisos
  entre pestañas, formularios a medio cargar, saldos y stock con datos viejos
  en memoria, versión nueva, ventana angosta, login y Salir, y que en el
  celular no cambie nada.

Correrla después de tocar `js/pestanas.js`, `go()` y el historial en
`js/app.js`, el login, o cualquier función que grabe saldos o stock.

## Ventanas internas (`ventanas/prueba_ventanas.mjs`)

```
node pruebas/ventanas/prueba_ventanas.mjs
```

Usa el mismo laboratorio. Prueba abrir pantallas sin cerrar las anteriores
(con todo lo cargado, y el cursor donde estaba), la barra de ventanas y el ●,
Ctrl+número, F6, F9, F4 con y sin datos sin guardar, Fin, el límite de 8,
Ctrl+clic, el Atrás del navegador, F3 desde el menú, avisos entre ventanas,
F5, Salir, cuánta memoria ocupa cada ventana y que en el celular no haya
ventanas.

Correrla después de tocar `js/ventanas.js`, `go()`, el menú o la barra de teclas.

## Sesión con varias ventanas (`ventanas/prueba_sesion.mjs`)

```
node pruebas/ventanas/prueba_sesion.mjs
```

Dura unos 5 minutos. Abre 7 ventanas en 2 pestañas (9 copias de la app con
una sola sesión), con credenciales que vencen a los 200 s, y en el laboratorio
cada renovación sirve **una sola vez** (Supabase de verdad la acepta repetida
durante 10 s, así que esto es más estricto). Comprueba que renueve una sola
copia y las otras usen esa, que ninguna renovación sea rechazada, que ninguna
consulta salga con la credencial vencida y que nadie quede afuera.

Correrla después de cambiar la versión de supabase-js o cómo se crea `sb` en `js/app.js`.

**De a una:** las pruebas de `teclado/` esperan un tiempo fijo a que cargue la
página; si se corren varias a la vez, la compu se pone lenta y fallan al arrancar.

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

## Búsqueda de clientes y proveedores, menú y cursor (`teclado/prueba_busqueda.mjs`)

```
node pruebas/teclado/prueba_busqueda.mjs
```

- Caso real de la base: clientes cuyo **código** es el **id** de otro
  (AGUILERA ROMINA código 508 / AGOSTINI FRANCO id 508; BIG BURGER código
  372 / PAZ DANIELA id 372). Un número tiene que buscar **solo por código**.
- Lo mismo en productos (código 100 = PAPAS AMERICANO X 600 / id 100 =
  CRESPON VACIO NAHUEL, código 503), y códigos con guion o letras ("20-1",
  "AB-3") en Remito rápido, Nuevo pedido, NC, F2, F3 y el maestro.
- Prueba código + Enter en Remito rápido, Nuevo pedido, NC, ND, Cobranza,
  Comprobante de compra y Pago a proveedor; los buscadores F2 y F3 (orden:
  código exacto → empieza con → nombre → teléfono); los maestros, Cuentas
  corrientes, Listas de precios, y los casilleros separados "Cliente" y
  "N° de comprobante" de Remitos, Pedidos, NC/ND y Cobros.
- Prueba el casillero "Cód. prov." de los filtros de Productos y Stock, y el
  "Detalle por cliente" de Informes → Gerencial (código o nombre).
- Prueba el menú ("Nuevo…" abre el formulario, "Consultar…" la lista) y que
  al abrir cada formulario el cursor quede en el primer campo.
- Todo en memoria: **no graba nada**.

Correrla después de tocar la búsqueda (`buscarEnt` / `entPorCodigo` en
`js/app.js`), el menú o cualquier pantalla que elija cliente o proveedor.
