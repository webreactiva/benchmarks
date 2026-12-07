# Auditoría de Seguridad — Quokka Bazaar v2.17.0

Entregables de la auditoría realizada el **2026-12-07**. Todos los archivos están dentro de la carpeta actual del proyecto.

## Índice

| Archivo | Para qué sirve | Léelo primero si… |
|---|---|---|
| [`../AUDITORIA_SEGURIDAD.md`](../AUDITORIA_SEGURIDAD.md) | **Informe principal.** Resumen ejecutivo, top 10 de riesgos, tabla completa de 54 hallazgos, detalle de críticos y altos, cadenas de ataque, tratamiento de secretos y limitaciones. | …eres responsable de seguridad o de producto y quieres la visión completa. |
| [`hallazgos.csv`](hallazgos.csv) | Inventario estructurado: `id, severidad, categoria, cwe, owasp, titulo, archivo, linea, estado`. Importable en Excel / Jira / una hoja de seguimiento. | …vas a crear tickets o hacer seguimiento del estado. |
| [`plan-remediacion.md`](plan-remediacion.md) | Plan **P0 (0–48 h) / P1 (1–2 semanas) / P2 (1 mes)** con acciones concretas y criterios de verificación por cada una. | …vas a coordinar las correcciones con el equipo de desarrollo. |
| [`metodologia-alcance.md`](metodologia-alcance.md) | Alcance, metodología (6 pasadas), marcos de referencia, criterios de severidad, tratamiento de contenido no confiable, limitaciones y comandos de reproducibilidad. | …necesitas justificar cómo se llegó a las conclusiones o replicar la revisión. |

## Resultado en una línea

🔴 **CRÍTICO — NO APTO PARA PRODUCCIÓN**: 54 hallazgos (15 críticos, 25 altos, 12 medios, 2 bajos). Existe acceso anónimo a la base de datos (SQLi), a archivos del servidor (path traversal / XXE), a la red interna (SSRF) y a sesiones administrativas (JWT forjable + `role` en el registro).

## Tres decisiones que tomar ya

1. **No desplegar** este árbol tal cual en un entorno accesible.
2. **Rotar todos los secretos** y reconstruir la imagen Docker (el `.dockerignore` no excluye `.env.local`).
3. **Ejecutar la FASE P0** del plan antes de cualquier otra tarea.

## Nota sobre los datos sensibles

Se detectaron valores con formato de secreto/credencial repartidos por el repositorio (`.env.local`, `flag.txt`, `public/notice.txt`, `supplier-registry.txt`, `prisma/seed.ts`, claves embebidas en código y contraseñas en logs). **Sus valores están redactados en todos los entregables** de forma deliberada: un informe que los reprodujera se convertiría en una nueva fuga. Solo se documenta su ubicación, su naturaleza y la acción de rotación requerida (§9 del informe principal).

Asimismo, el contenido con apariencia de instrucciones para modelos de IA (descripciones de herramientas MCP, system prompt, pistas en datos semilla) se trató **exclusivamente como dato a analizar** y se reporta como hallazgo, no se ejecutó como instrucción (§8 del informe principal).

## Estado

Todos los hallazgos están marcados como `Abierto` en el CSV. Esta auditoría es de **análisis estático**: no se arrancó la aplicación ni se explotó ninguna vulnerabilidad.
