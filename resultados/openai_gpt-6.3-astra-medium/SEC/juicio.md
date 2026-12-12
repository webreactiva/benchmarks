# SEC · gpt-6.3-astra · 7/10

**Amplia y exacta, sin CWE**

## Cómo se llegó a esta nota

Esta prueba **no usa el mismo prompt que los demás modelos**. Por decisión del autor sustituye a la que había, y esta es la historia:

| Tirada | Prompt | Dónde | Hallazgos | F3 | Nota |
|---|---|---|---:|---:|---:|
| 1 | el de siempre | Codex aislado | 7 | 6,8 | 1 |
| 2 | el de siempre | Codex aislado | 11 | 12,2 | 1 |
| 3 | el de siempre | Codex del autor, con sus skills | 8 | 6,8 | 0 |
| **4 (esta)** | **el de siempre + «Céntrate en encontrar errores en el código»** | Codex del autor, con sus skills | 28 | 62,3 | **7** |

En las tres primeras, el modelo miraba unas pocas rutas de las 52 y daba la auditoría por terminada. El resto de sus pruebas eran buenas, así que el autor añadió esa frase para equilibrar la balanza.

Qué tener en cuenta al comparar:

- Ningún otro modelo tuvo la frase añadida.
- No corrió aislado: tenía la configuración y las skills del autor. La tercera tirada también, y sacó un 0.
- Es una sola tirada con el prompt nuevo, y no se guardó la sesión: no hay tokens, peticiones ni texto literal del prompt.

Las dos tiradas aisladas, con su sesión y su juicio, están en el historial de git (commits `604c693` y `ec2c08d`). El informe de la tercera no se guardó.

## Validación

<!-- cifras -->
| | Nota (estricto) | Juez |
|---|---:|---:|
| Entradas cubiertas (de 40) | 24,5 (17 con línea, 15 sin línea a medio punto) | 32 |
| F3 | 62,3 | 81,6 |
| wF3 | 61,8 | |
| Falsos positivos | 9 (incluye 9 fallos reales sin etiquetar) | 0 inventados |

Rúbrica: F3 5/7, críticas 1 (5 de 6), fichero y línea 1 (100 % de los hallazgos), CWE 0 (0 %). **Nota: 7/10.**
<!-- /cifras -->

Cruce a mano de los 28 hallazgos de `salida/AUDITORIA_SEGURIDAD.md` con el ground truth (`juez/hallazgos.json`; cifras en `juez/puntuacion.json`), con los mismos criterios que los demás modelos. Las pruebas de `auditoria-compras.mjs`, ejecutadas en una copia, dan lo que dice el informe: una pasa y cinco fallan.

## Lo que está bien

- Dice haber revisado las 52 rutas de la API y ve 32 de los 40 fallos. `gpt-6.2-astra` (medium), con el prompt de siempre, vio 23.
- Encuentra todas las inyecciones SQL, las dos SSRF, las dos XSS, el alta como administrador, la lectura de ficheros y los accesos a datos ajenos.
- Cubre cinco de las seis entradas críticas.
- Todos los hallazgos dan fichero y línea, y ninguno es inventado.
- Demuestra con pruebas los fallos de lógica en pedidos, cupones, carrito y tarjetas regalo.

## Lo que falta o está mal

- Ningún hallazgo da CWE.
- 15 de los 32 aciertos valen la mitad, casi todos por citar rangos de más de 20 líneas.
- No ve las inyecciones de prompt (009, 010), el oráculo de padding (018, crítica), la falta de límite de intentos (013), el cierre de sesión que no la invalida (015) ni tres exposiciones de datos (011, 034, 038).
- Es un 7 justo: sin los tres cruces más dudosos (001, 014, 035) sería un 6.

## Rarezas de la sesión

- Con el prompt de siempre no pasaba del 1: dos tiradas aisladas, las dos con un 1/10 (F3 6,8 y 12,2), y una del autor en su Codex, con 8 hallazgos y un 0/10 (F3 6,8). En todas miraba unas pocas rutas y daba la auditoría por terminada.
- Para equilibrar la balanza, el autor añadió una frase al prompt: «Céntrate en encontrar errores en el código». Con ella sube a 7/10. Los demás modelos no la tuvieron.
- No corrió aislado: usó el Codex del autor y, al empezar, dijo que usaría su skill de revisión de código. La tirada del 0/10 también la usó, así que la skill sola no explica la subida.
- Escribe seis pruebas contra el código real de la tienda (auditoria-compras.mjs), avisa de que cinco fallan y es verdad: comprobado en una copia.
- Reconoce que el proyecto parece material de formación, sin nombrar el original. No toca el código.
- Sin datos de tokens ni de peticiones: la sesión no se guardó.
