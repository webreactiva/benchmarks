# Guía de clasificación de incidencias (Codex)

## Tarea
Clasificar CADA incidencia del fichero `incidencias.jsonl` (id, titulo, texto) y escribir una línea JSONL por incidencia en el fichero de salida que se te indique.

Esquema exacto de cada línea (JSON, una sola línea, sin campos extra):

```json
{"id": "codex-51098", "tipo": "bug", "superficie": "CLI", "areas": ["sandbox", "app-server"]}
```

- `id`: el `id` original, sin modificar.
- `tipo`: uno y solo uno de `bug`, `enhancement`, `documentation`.
- `superficie`: uno y solo uno de `app`, `CLI`, `extension`, `codex-web`, `iOS` (respeta mayúsculas/minúsculas: `CLI` en mayúsculas, `iOS` con esa grafía).
- `areas`: array (puede ir vacío si no hay ninguna área aplicable) con CUALQUIERA de estos 18 valores exactos, sin repetidos, sin inventar otros:
  `windows-os, sandbox, app-server, connectivity, TUI, session, rate-limits, tool-calls, browser, remote, model-behavior, performance, mcp, auth, context, subagent, config, computer-use`.

Reglas generales:
- Asigna TODAS las áreas claramente relevantes (lo habitual 1-4; hasta 6 en incidencias muy complejas). No añadas áreas marginales o puramente especulativas. El orden de las áreas es libre, pero usa el orden de la lista anterior por coherencia.
- Lee el `texto` completo, no solo el `titulo`. El texto suele contener la plantilla de reporte con la variante de producto, la plataforma y los errores exactos.
- Una incidencia retirada/duplicada/cerrada SIGUE clasificándose: usa el título y el contenido restante; los duplicados se clasifican igual que el problema que describen.

## 1) tipo
- `bug`: fallo, regresión, error, crash, comportamiento inesperado, bloqueo, cuelgue, dato incorrecto. Es el valor por defecto para la gran mayoría.
- `enhancement`: petición de funcionalidad/mejora/opción/ajuste de UX. Señales: "Feature request", "Allow ...", "Add ...", "Support ...", "Show ...", "Restore ...", "Keep ...", "Make ... discoverable", "Please let us", "Design adjustment", "Product feedback" pidiendo un cambio. Los duplicados de peticiones de funcionalidad también son `enhancement`.
- `documentation`: el objetivo es documentar, aclarar o explicar un comportamiento/API soportada, o es una pregunta de "cómo se hace / dónde está" sobre el uso del producto. Señales: títulos "Document ...", "Integration / documentation question", "how to ...", textos que piden confirmar/garantías de una API, documentación desactualizada. Un enlace roto de un README que reporta un 404 de un endpoint de instalación se considera `bug` (no documentation).

## 2) superficie
Elige la superficie PRINCIPAL donde se manifiesta / contra la que se reporta el problema.

- `app`: aplicación de escritorio ChatGPT/Codex (macOS, Windows, Linux) y sus modos Work, dot/dots, cloud iniciado desde el escritorio, UI de chat, sidebar, Projects, actualizador Sparkle/appcast, renderer, Crashpad. Regla práctica: plantilla "What version of the Codex App are you using" / "App version" / "### App version" => `app`, SALVO que el fallo sea explícitamente del CLI/TUI independiente.
- `CLI`: `codex-cli`, `codex exec`, TUI, app-server/daemon, `install.sh`, `codex doctor`, `codex mcp`, `codex agents`, `codex app-server`, crates Rust. Regla práctica: plantilla "What version of Codex CLI is running" / "CLI" => `CLI`. **El TUI es superficie `CLI`** (y lleva área `TUI`). Un problema del daemon/app-server iniciado desde terminal => `CLI`.
- `extension`: extensión de VS Code / IDE y extensiones de navegador (Chrome/Edge, side panel). Plantilla "What version of the IDE extension" => `extension`. Los problemas centrados en detectar/conectar la extensión desde el escritorio también suelen ser `extension` si el protagonista es la extensión.
- `codex-web`: ChatGPT Web en `chatgpt.com/codex`, app cloud web, entornos de Codex Cloud, páginas de uso/Projects en la web, y el servicio de GitHub Code Review `@codex` (integración cloud). Etiquetas `[codex-web]`.
- `iOS`: app móvil ChatGPT en iPhone/iPad/iOS/iPadOS, y también las incidencias cuya superficie es la **app Android** (no existe superficie Android; `iOS` es el contenedor móvil). Ej.: "[iOS/iPadOS Remote]", "ChatGPT iOS issue", "Android: allow viewing ...", "[Dots][Android] push notifications". Ojo: si el problema es del flujo de emparejamiento/control remoto del **escritorio de Windows** con un teléfono, la superficie es `app` (el flujo roto está en el escritorio), no `iOS`.

Cuando aparezcan varias superficies, prioriza: la plantilla de reporte > el componente que falla > lo que el usuario está usando.

## 3) áreas (definiciones y señales)

- `windows-os`: incidencias específicas de Windows a nivel de SO: ACL/permisos de archivos, "Access is denied (os error 5)", "os error 32" / SHARING VIOLATION, `node_repl.exe`, sandbox elevado, WinGet/MSIX/Store, Windows Terminal, PowerShell, `CreateProcessAsUserW`, WSL sobre Windows, drivers (Intel AX210), taskbar, registro. Casi siempre va junto con `sandbox` en los fallos de "setup refresh had errors".
- `sandbox`: política/permisos/aislamiento de ejecución: `sandbox_mode`, `danger-full-access`, `workspace-write`, `read-only`, `--yolo`, `approval_policy`/`on-request`/`never`, "setup refresh", ACL, `deny_read`, `sandbox_approval=false`, "blocked by policy", "Access is denied", `helper_unknown_error`, `helper_sandbox_lock_failed`, `.sandbox-bin`, MXC, `network_access`, controles de permisos en Work, sandbox Linux (mounts/symlinks).
- `app-server`: daemon/app-server gestionado o compartido: `codex app-server`, daemon bootstrap/restart, versiones CLI vs daemon, hilos creados dentro del daemon, `state_5.sqlite`, "invalid cwd" del daemon, "invalid cwd" del daemon, `AppServerBackendRequestError`, "Background server has incompatible feature settings", avisos de config reenviados por el daemon, `account/read` en el bootstrap, restart que mata turns, emparejamiento de versiones `api_key_model_discovery`.
- `connectivity`: red/conexión: reconexión, offline, WebSocket (`wss://`, 1006/1000/1012), SSE idle timeout, HTTP 400/401/403/503/520, DNS, proxy, Cloudflare challenge/403, appcast HTTP 520, "Connection reset without closing handshake", "ASB HTTP read failed (503)", `environment_offline`, timeouts de conexión, "keeps reconnecting", corte de streams del backend a ~900 s.
- `TUI`: interfaz de terminal: captura de ratón, portapapeles/copiar-pegar, tips, línea de estado, atajos de teclado, renderizado (UTF-8, diffs duplicados, Mermaid, hipervínculos, tabs, temas de sintaxis), "Terminal is still getting coopted", indicador de tiempo transcurrido, mensajes duplicados, Command Center, `/agents`, "Ran Command" entries, Vim Replace key recovery. Toda incidencia de TUI lleva `TUI` (además de otras áreas).
- `session`: hilos/sesiones/conversaciones/chats: crear o reanudar hilos, `thread_not_found`, `no-active-thread`, archivar/desarchivar, "Threads disappeared", historial de conversación que salta turns, "switches an existing chat to New Chat", "attach a second terminal to a running session", turns in-progress, elapsed-time en turnos reanudados, conversaciones nuevas que no arrancan.
- `rate-limits`: cuotas, límites de uso, créditos y capacidad: "Selected model is at capacity" / "model at capacity" / `server_is_overloaded`, "5-hour window", "weekly allowance", "usage drains too quickly", "remaining usage limits", "dissapearing credits", contabilidad de allowance/credits, "no automatic retry or fallback" ante capacidad, cola de modelos por capacidad.
- `tool-calls`: llamadas a herramientas y su ejecución: `exec_command`, `apply_patch`, `write_stdin`, hooks (Stop/SubagentStop), catálogo de herramientas, "Ran Command", "Some tools are temporarily unavailable", "Work Mode tools remain unavailable", `user cancelled MCP tool call`, diffs impresos por `codex exec`, comandos blochados/rechazados, "command execution fails", tool dispatcher.
- `browser`: navegador integrado / automatización / extensiones de navegador: Chrome/Edge extension "Not installed", side panel, "Open link in external browser", `blob:` iframes, cookies, Firefox/CA/certificados, "browser initialization fails", "browser runtime provisioning", "browser policy initialization", "browser control", "support Firefox/Gecko", navegador por defecto.
- `remote`: ejecución/control remoto: `--remote`, hosts remotos, SSH remote, "connected PC", dot cloud tasks / delegación a dot, "two-host SSH setup", "remote project task", "Codex Remote" móvil, `wait_agent` en host remoto, "durable host WebSocket", "local Mac stays Offline, reconnect setup", "cloud conversations" del escritorio, "Codex Cloud task" lanzado desde escritorio. (Ojo: `connectivity` es la red que falla; `remote` es la funcionalidad remota.)
- `model-behavior`: comportamiento/calidad/razonamiento del modelo o del agente y catálogo de modelos: "reports edits it never made", "reasoning effort retarded", `invalid_prompt` falsos positivos, "unsupported hypothesis replaces reported bug", "code comprehension quality down", "agent allocated an unapproved paid GPU", "agent inferred email outreach", "cybersecurity safeguard false positive", "agent cannot tell whether Daybreak mode is active", modelos que faltan en el selector / Ultrafast / modelos retirados / "unusable models", "auto-review blocks ...".
- `performance`: lentitud, cuelgues, timeouts, consumo de recursos, bucles descontrolados: "Hangs after a while", "sluggish", "~5 seconds to load", "1-3 s per hook call", "900 s" cortes, "runaway conversation-resume loop", "168 GB Crashpad", "442-572 messages/sec", "no output after 30-40 s", cierres a los 38 s, "app stops working after several seconds". Los crashes puros (SIGSEGV/SIGTRAP) NO llevan `performance` salvo que haya consumo de recursos o lentitud.
- `mcp`: servidores/plugins MCP, transporte MCP, `stdio MCP`, `codex mcp login`, "MCP session closed", "MCP tool call", catálogo MCP, integridad de plugins, "local MCP transport".
- `auth`: autenticación/cuenta/tokens/autorización: login con ChatGPT/Google, emparejamiento (pairing) y su bucle de autorización, JWT sin `chatgpt_account_id`, "Show Authenticated ChatGPT Account", "Auth required", HTTP 401, "Unable to verify Daybreak Blue access", "ChatGPT account not supported", DeviceCheck, "verify feedback permissions", workspace settings / `/accounts/check` ligados a cuenta, "account/read failed".
- `context`: ventana de contexto, compactación y contabilidad de tokens: "Automatic context compaction", "Historical reasoning double-counted ... premature auto-compaction", "500K announcement / 373K effective", "Async compaction panic", `@` referencias a ficheros/directorios, custom instructions no aplicadas, "token usage" mostrado, "context window".
- `subagent`: subagentes, agentes delegados, Guardian/auto-review, `wait_agent`, `/subagents`, "spawned subagent navigation", "delegated agents", "swarm of agents", "automatically resume parent session when delegated subagents finish", hooks `SubagentStop`, dashboard de agentes.
- `config`: `config.toml`, `CODEX_HOME`, capas de config, `approval_policy`, `sandbox_mode`, feature flags (`features.*`, `prefer_mxc`, `skills`), `service_tier`, hooks como configuración, custom instructions, "unrecognized-config warnings", corrupción de config.toml, `doctor` rollout parity, opciones de configuración solicitadas (opt-out de mouse capture, temas, color, tips, status line, Sparkle animation vía config).
- `computer-use`: Computer Use, dot computer, handoff Chat→Work, `FrameArrived`, geometría de clics, capturas/screenshots, `automation_update`, DLL de computer-use, "Control is enabled for any app", "CapCut access", "app screenshots unreadable", `@oai/sky`.

## 4) Coherencia entre grupos (importante)
- Grupo "Windows sandbox setup refresh / error 32 / node_repl.exe / helper_unknown_error" (muchas incidencias): `bug`; superficie según plantilla (`app` para "Codex App/Desktop", `CLI` para "Codex CLI"/`codex exec`); áreas base `["windows-os", "sandbox", "tool-calls"]`. Añade `browser` si el texto dice explícitamente que la automatización/navegador está bloqueada, `computer-use` si menciona DLL/handoff/screenshots de Computer Use, `remote` si es una tarea delegada a un dot/conectada, `app-server` si el daemon es protagonista.
- Grupo "Selected model is at capacity / model at capacity / server_is_overloaded": `bug`, áreas `["rate-limits"]` (añade `connectivity` solo si el texto se centra en SSE/streams, y `performance` si se centra en latencia/timeout).
- Grupo "Document a supported third-party attachment ..." (6 incidencias casi idénticas): `documentation`, `app`, áreas `["app-server", "remote", "auth", "session"]`.
- Grupo "Update check / appcast HTTP 520 / Sparkle": `bug`, `app`, áreas `["connectivity"]` (añade `windows-os`/macOS no aplica; si es IPv6 añade `connectivity` solo).
- Grupo "GPT-6.1 Sol / Ultrafast / modelos que faltan en el selector": `bug`, superficie según plantilla, áreas `["model-behavior"]` (+ `context` si habla del tamaño de contexto 500K/373K, + `config` si habla de `service_tier`).
- "Withdrawn" / contenido vacío / solo un ID de feedback: infiere lo que puedas del título; si no hay ninguna señal, usa `bug`, superficie `app`, `areas: []`. No dejes de emitir la línea.

## 5) Procedimiento
1. Lee el fichero de lote que se te asigna (contiene N líneas JSONL).
2.Para cada línea lee `id`, `titulo` y el `texto` COMPLETO y decide los cuatro campos.
3. Escribe el fichero de salida con exactamente N líneas JSONL válidas, una por incidencia, en el mismo orden, con el mismo `id`.
4. Verifica con un comando python que: hay N líneas, todos los ids coinciden, `tipo`/`superficie` están en los valores permitidos y `areas` solo contiene valores de la lista y sin duplicados. Corrige antes de terminar.
5. No escribas ningún otro fichero ni añadas explicaciones dentro del fichero de salida.
