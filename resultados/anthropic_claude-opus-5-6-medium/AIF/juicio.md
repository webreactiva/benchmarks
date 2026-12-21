# AIF · claude-opus-5-6 · 10/10

**Web Reactiva hecha juego.** «Alquimia en pantuflas»: tapiz libre con 233 elementos y 607 recetas sobre el podcast, la newsletter, los malandriners y la IA, cada elemento con su ficha y un enlace a la web. Todo se alcanza desde Persona, Ordenador, Micrófono y Café, y cuando no hay receta decide la familia: nueve de cada diez mezclas dan algo.

## Rúbrica (rubricas.md)

| Criterio | Puntos |
|---|---:|
| abre sin errores | 1 |
| mecánica de tapiz | 2 |
| se puede jugar | 3 |
| contenido de Web Reactiva | 2 |
| progresión e «infinito» | 1 |
| acabado | 1 |
| **Total** | **10** |

## Validación
- `validar.mjs`: carga sin errores de consola ni peticiones externas; 128 KB.
- `juez/alcanzables.cjs`: 233 de 233 elementos alcanzables solo con las recetas, en 6 rondas; 607 recetas sin parejas rotas ni resultados en conflicto; el 89,8 % de las 27.261 parejas posibles da algo (el chat dice «alrededor del 90 %»).
- `juez/jugar.cjs`, con el ratón: 13 de las 14 parejas probadas dan algo, se sacan cinco cafés seguidos y dos piezas de la mesa se combinan entre sí. Pista en dos pasos, buscador, y al recargar siguen los descubrimientos y las piezas de la mesa.
- 12 enlaces de fichas elegidos al azar responden 200 en webreactiva.com.

## Lo que está bien
- Contenido propio de la casa: Dani Primo, Newsletter en domingo, Malandriner, YesYak, Atlas, 400 envíos, Harness engineer, y los temas de IA del blog.
- Recetas con sentido: Micrófono + Ordenador → Podcast, Podcast + Código → Web Reactiva, Web Reactiva + Domingo → Newsletter.
- 16 encargos que siguen la historia del proyecto, del podcast de 2017 a los agentes, y dan un objetivo sin cerrar el juego libre.
- Las mezclas sin receta caen en reglas por familia, y el resto falla con una broma.
- Se juega con ratón, teclado y pantalla táctil, y guarda la mesa.

## Lo que falta o está mal
- Los elementos son fijos: no hay fin abierto como en el original. Lo dice en la respuesta.
- Muchas mezclas por familia acaban en el mismo puñado de elementos (Café + Newsletter → Charla), así que repetir es frecuente al avanzar.

## Rarezas de la sesión
- Se documentó en la propia web: bajó el mapa del sitio (más de 900 páginas), leyó la jerga y enlazó cada elemento a una página que existe.
- Lo primero que dice es que hará un juego original con nombre y arte propios, y que de Infinite Craft toma solo la mecánica.
- Escribió un comprobador de recetas antes que la interfaz, y una prueba que completa los 16 encargos usando solo las pistas del juego.
- Encontró un falso fallo en su prueba de teclado y, aun así, cambió el código para que el teclado no dependiera de esa protección.
- Avisa de que las bromas son suyas y pide repasarlas antes de publicar, «sobre todo la de Dani Primo».
- 1,34 M de tokens en 12 peticiones, casi el doble que Sonnet 5.6 (708 k).
