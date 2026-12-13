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
