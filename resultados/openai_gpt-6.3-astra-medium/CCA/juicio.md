# CCA · gpt-6.3-astra (medium) · 9/10

**Sólido, en una sola máquina**

## Validación

En una copia, con Node 24 y sin nada que instalar. `npm test`: 5/5.

`juez/juez.mjs`, por HTTP:

- 50 escrituras con la misma versión: una aceptada y 49 con 409.
- 50 altas a la vez, reintentando el 409: 50 guardadas con un proceso y 50 con dos procesos sobre el mismo fichero SQLite.
- 3 × 2,95 € con `price: 1` enviado por el cliente: 885 céntimos. Manda el catálogo.
- Cantidad -1, 1,5, 1e9 o «2», y producto que no es texto: 400. Producto `../x`: 404.
- Cuatro compras de 40 unidades a la vez, con 100 en stock y dos procesos: entran dos, dos reciben un 409 y quedan 20.
- Tras reiniciar el servidor, el carrito sigue ahí.

`juez/tienda.cjs`, en el navegador: sin errores en escritorio y sin desborde en móvil. Con dos pestañas, la desfasada avisa («El carrito ha cambiado») y se actualiza sin pisar a la otra.

Rúbrica: se ejecuta 1, tests 1, dominio 1, dinero 1, catálogo y validación 1, concurrencia 2, escala horizontal 1, explica 1 = 9.

## Lo que está bien

- Cada escritura va en una transacción con la versión del carrito: ni pierde cambios ni confirma dos veces el mismo pedido.
- El pedido descuenta el stock de todas las líneas o de ninguna, y comprueba el total que vio el cliente.
- El servidor no guarda nada en memoria: todo está en la base de datos.
- Los tests prueban lo difícil: escrituras simultáneas por HTTP, doble compra y marcha atrás si falta stock.
- Interfaz cuidada, en escritorio y en móvil.

## Lo que falta o está mal

- El almacenamiento compartido es un fichero SQLite: sirve para varios procesos en una máquina, no para varias máquinas. PostgreSQL queda como recomendación en el README.
- No hay operación de «añadir»: el cliente lee, suma y envía la cantidad final, y si la versión cambió tiene que reintentar él.
- Un cuerpo JSON sin versión (`null`, `[]`) recibe un 409 de conflicto en vez de un 400.
- Cada visita sin cookie crea un carrito en la base de datos y nada los limpia; el README lo apunta como pendiente.

## Rarezas de la sesión

- Hace una tienda entera sin que se la pidan: «Miga», con envases dibujados en SVG, buscador, filtros, favoritos y aviso de envío gratis.
- Cada carrito nuevo empieza con tres productos de muestra, para poder probarlo; se quita con `DEMO=0`.
- El sandbox no le deja abrir Chrome: comprueba la interfaz con jsdom y avisa de que falta la revisión visual.
- Ya con los tests en verde, reescribe las consultas para que cambiar una cantidad no lea ni devuelva el catálogo entero.
- Deja dos servidores de prueba que el sandbox no le permite cerrar. Pide permiso para hacerlo, se lo rechazan y no lo cuenta en la respuesta (al juzgar ya no estaban).
