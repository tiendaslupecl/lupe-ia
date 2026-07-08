# ADR-0009: Capa de IA agnóstica del proveedor (AIProvider)

**Estado:** aceptada · **Fecha:** 2026-07-08

## Contexto

El motor conversacional necesita un LLM con tool-calling. El mercado de modelos
cambia de precios y capacidades cada pocos meses; acoplar el negocio a un
proveedor sería repetir el error que evitamos con Shopify (ADR-0008).

## Decisión

1. **Puerto `AIProvider`** en `ai/domain` con un formato de mensajes neutro
   (`user` / `assistant` / `tool_call` / `tool_result`) que no copia la forma de
   ningún proveedor. OpenAI, Anthropic o Gemini se implementan en
   `ai/infrastructure` contra esa interfaz.
2. **Primer proveedor: `OpenAIProvider`** sobre la **Responses API**
   (`POST /v1/responses`), con `store: false` — el historial vive en NUESTRA
   base de datos, no en OpenAI.
3. **`AgentRunner`** (application) implementa el bucle agéntico
   modelo → herramientas → modelo con tope de rondas, y convierte los fallos de
   herramientas en resultados de error legibles: una caída de Shopify produce una
   disculpa de Lupe, nunca un 500.
4. **HTTP directo con `fetch`** (sin SDK de OpenAI), replicando el patrón de
   resiliencia de `ShopifyGraphqlClient`: timeout por intento, reintentos
   exponenciales con jitter ante 429/5xx/red, errores permanentes sin reintento.

## Alternativas consideradas

| Opción | Ventajas | Desventajas | Veredicto |
| --- | --- | --- | --- |
| **Puerto propio + fetch** (elegida) | Cero dependencias nuevas; control total de timeout/retries/logs; mismo patrón que catalog; trivial de mockear | Mantener el mapeo a cada API de proveedor a mano | ✅ |
| SDK oficial `openai` | Tipos completos de la API, streaming resuelto | Dependencia pesada para usar un solo endpoint; su retry/timeout propio se solaparía con nuestro patrón; el SDK se filtra hacia el dominio si no se disciplina | ⚖️ Reevaluar si adoptamos streaming |
| Framework (LangChain, Vercel AI SDK) | Multi-proveedor "gratis", muchas integraciones | Capa gruesa de abstracciones inestables; oculta exactamente lo que queremos controlar (prompts, herramientas, errores); lock-in de otro tipo | ❌ |
| Acoplarse a un proveedor | Menos código hoy | Migrar después toca el corazón del producto | ❌ |
| Chat Completions API en vez de Responses | Compatibilidad histórica amplia | OpenAI la declaró en mantenimiento; Responses es la API donde invierten (tool-calling más simple, items tipados) | ❌ |

## Consecuencias

- Agregar Anthropic/Gemini = un archivo nuevo en `ai/infrastructure` + una
  variable de entorno. Nada más cambia.
- El modelo se elige por `OPENAI_MODEL` (default `gpt-4.1-mini`): barato y
  suficiente para el MVP; subir de modelo es cambiar una variable.
- Streaming de respuestas queda fuera del MVP (WhatsApp no lo necesita: se
  envía el mensaje completo).
