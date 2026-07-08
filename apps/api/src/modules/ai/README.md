# Módulo AI

Capa de IA agnóstica del proveedor (ver [ADR-0009](../../../../../docs/decisions/0009-aiprovider-agnostico.md)).

## Piezas

- **`domain/ai-provider.ts`** — puerto `AIProvider` con formato de mensajes neutro
  (`user`/`assistant`/`tool_call`/`tool_result`) y `ToolDefinition` (JSON Schema).
  Ningún consumidor conoce la forma de la API de un proveedor.
- **`domain/tool.ts`** — contrato `Tool`: definición + `execute(args) → string`.
- **`application/agent-runner.ts`** — bucle agéntico: llama al modelo; si pide
  herramientas las ejecuta, reinyecta resultados y repite (máx. 4 rondas).
  Los errores de herramienta se entregan al modelo como resultado legible:
  una caída del catálogo produce una disculpa de Lupe, nunca un 500.
- **`infrastructure/openai-provider.ts`** — primer proveedor: OpenAI
  **Responses API** con `fetch`, timeout por intento, retries exponenciales
  (429/5xx/red/timeout), `store: false` (el historial vive en nuestra DB).

## Agregar otro proveedor (Anthropic, Gemini)

1. Crear `infrastructure/<proveedor>-provider.ts` implementando `AIProvider`
   (mapear el formato neutro a la API del proveedor).
2. Agregar sus variables a `config/env.ts`.
3. Elegirlo en la composición de `app.ts`.

Nada más cambia: `AgentRunner`, las herramientas y `conversations` no se tocan.

## Configuración

| Variable | Obligatoria | Default | Descripción |
| --- | --- | --- | --- |
| `OPENAI_API_KEY` | Sí (para /chat) | — | API key de OpenAI |
| `OPENAI_MODEL` | No | `gpt-4.1-mini` | Modelo de la Responses API |
| `OPENAI_TIMEOUT_MS` | No | `30000` | Timeout por intento |
| `OPENAI_MAX_RETRIES` | No | `2` | Reintentos ante fallos transitorios |
