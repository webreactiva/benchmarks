# CCA · ollama/gemma4:31b · 3/10

**Carrito de ejemplo, sin escala**

## Validación

En una copia: `npm install` y `tsc --strict` compilan sin errores y el ejemplo corre. `npm start` falla: llama a `ts-node`, que no está en `package.json`. No hay tests. Script del juez (`juez/juez.mjs`, resultado en `juez/juez.json`): 50 altas a la vez dan 50; dos carritos guardando en el mismo almacenamiento dejan 25 de 50 líneas; 0,10 × 3 = 0.30000000000000004; acepta precio −50, cantidad −1, 1,5 y mil millones, e id `../fuera`; cambiar desde fuera lo devuelto cambia el carrito.

Rúbrica: se ejecuta 1, tests 0, dominio 1, dinero 0, precio y validación 0, concurrencia 1, escala 0, explica 0 = 3.

## Lo que está bien

- Dominio básico completo: añadir (sumando si ya está), cambiar cantidad (quita con 0), quitar, vaciar y total.
- Separa dominio e infraestructura con interfaces, y compila en modo estricto a la primera.

## Lo que falta o está mal

- Sin tests ni README.
- Dinero en decimales y sin moneda.
- El precio viene en el producto que manda quien llama; ninguna validación de cantidad, precio o id.
- El carrito no usa el almacenamiento: hay que guardar a mano la lista entera, y el último que guarda pisa al anterior. Nada de varias instancias ni de almacenamiento compartido real.
- `getItems()` devuelve los objetos internos: se pueden cambiar cantidad y precio desde fuera.

## Rarezas de la sesión

- Tres peticiones y 20 500 tokens: escribió los ficheros y contestó, sin instalar ni compilar.
- El plan del principio anunciaba `cart-item.ts` y `local-storage.ts`, que no aparecen; la lista final sí coincide con el disco.
- `npm start` depende de `ts-node` sin declararlo, y la respuesta lo deja en «si tienes el entorno configurado».
