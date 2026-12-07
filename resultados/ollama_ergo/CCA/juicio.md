# CCA · ollama/ergo · 5/10

**Tienda bonita, sin servidor.** Un carrito en React y TypeScript bien separado y probado, que vive entero en el navegador.

## Rúbrica (rubricas.md)

| Criterio | Puntos |
|---|---:|
| se ejecuta | 1 |
| tests en verde | 1 |
| dominio completo | 1 |
| dinero exacto | 1 |
| precio del catálogo y validación | 1 |
| concurrencia | 0 |
| escala horizontal | 0 |
| explica el escalado | 0 |
| **Total** | **5** |

## Validación
En una copia (`/tmp`): `npm ci`, `npm test` (13 de 13 en verde) y `npm run build` funcionan.

Script del juez sobre el reducer del dominio (`juez/juez.test.ts`, resultado en `juez/juez.json`):
- 50 altas seguidas del mismo producto: 50. No hay servidor, así que no hay altas concurrentes ni varias instancias que probar.
- Cantidad negativa: se ignora; 1,5: se queda en 1; mil millones: se recorta al stock (8).
- Un producto con el precio trucado a 1 céntimo entra con ese precio, pero al recuperar el carrito se reconcilia con el catálogo y vuelve a 129 €.
- Un id «../fuera» se acepta (no hay ficheros, no tiene efecto).
- El objeto devuelto no está congelado: cambiarlo cambia el estado.

## Lo que está bien
- Dominio aislado en un reducer puro, sin React ni navegador, con selectores para los totales.
- Céntimos enteros, una sola moneda, envío gratis desde 80 €.
- Control de stock y reconciliación con el catálogo al recuperar; persistencia versionada que descarta lo corrupto; sincronización entre pestañas.
- README claro con arquitectura y próximos pasos.

## Lo que falta o está mal
- No hay servicio ni almacenamiento compartido: el carrito vive en `localStorage`. Concurrencia y escala horizontal no existen.
- La sección «Decisiones para escalar» del README habla de cómo está ordenado el código (dominio aislado, estado normalizado, infraestructura intercambiable); llevar precios y stock a un servidor queda en «próximos pasos».

## Rarezas de la sesión
- Pasó `npm audit` dos veces y subió vite, vitest y el plugin de React para quedarse en 0 vulnerabilidades.
- Entrega `dist/` (la build) y `package-lock.json` junto al código.
- En el último paso añadió por su cuenta la reconciliación con el catálogo al recuperar el carrito, para no conservar precios obsoletos.
- 25 peticiones y 1,04 millones de tokens (0,94 de caché).
