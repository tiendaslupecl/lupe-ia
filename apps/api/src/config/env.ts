import { z } from 'zod';

/**
 * Esquema de variables de entorno de la API.
 * Todo acceso a `process.env` pasa por aquí: si falta una variable
 * obligatoria la app no arranca (fail fast), en vez de fallar en
 * runtime a mitad de una conversación con un cliente.
 */

/** Trata "" como no definida (los .env suelen dejar `VAR=` vacío). */
const optionalNonEmpty = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess((value) => (value === '' ? undefined : value), schema.optional());

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(3001),
    HOST: z.string().default('0.0.0.0'),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),

    DATABASE_URL: z.string().url(),

    // --- Shopify (módulo catalog) ---
    // El par dominio+token habilita el módulo; deben definirse juntas.
    SHOPIFY_STORE_DOMAIN: optionalNonEmpty(
      z
        .string()
        .regex(
          /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/i,
          'debe ser el dominio *.myshopify.com de la tienda (no el dominio público)',
        ),
    ),
    SHOPIFY_ADMIN_ACCESS_TOKEN: optionalNonEmpty(z.string().min(1)),
    SHOPIFY_API_VERSION: z
      .string()
      .regex(/^\d{4}-(01|04|07|10)$/, 'versión de Admin API con formato YYYY-MM (trimestral)')
      .default('2025-10'),
    SHOPIFY_TIMEOUT_MS: z.coerce.number().int().positive().max(60_000).default(5000),
    SHOPIFY_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(2),

    // --- OpenAI (módulos ai + conversations) ---
    // Sin OPENAI_API_KEY el endpoint /chat queda deshabilitado.
    OPENAI_API_KEY: optionalNonEmpty(z.string().min(1)),
    OPENAI_MODEL: z.string().default('gpt-4.1-mini'),
    OPENAI_TIMEOUT_MS: z.coerce.number().int().positive().max(120_000).default(30_000),
    OPENAI_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(2),

    // Integraciones futuras — opcionales; pasarán a validarse en grupo
    // cuando se implemente cada módulo.
    WHATSAPP_PHONE_NUMBER_ID: z.string().optional(),
    WHATSAPP_ACCESS_TOKEN: z.string().optional(),
    WHATSAPP_WEBHOOK_VERIFY_TOKEN: z.string().optional(),
    ANTHROPIC_API_KEY: z.string().optional(),
  })
  .superRefine((env, ctx) => {
    const hasDomain = env.SHOPIFY_STORE_DOMAIN !== undefined;
    const hasToken = env.SHOPIFY_ADMIN_ACCESS_TOKEN !== undefined;
    if (hasDomain !== hasToken) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [hasDomain ? 'SHOPIFY_ADMIN_ACCESS_TOKEN' : 'SHOPIFY_STORE_DOMAIN'],
        message: 'SHOPIFY_STORE_DOMAIN y SHOPIFY_ADMIN_ACCESS_TOKEN deben definirse juntas',
      });
    }
  });

export type Env = z.infer<typeof envSchema>;

/** Env con la configuración de Shopify garantizada (habilita el módulo catalog). */
export type ShopifyEnv = Env & {
  SHOPIFY_STORE_DOMAIN: string;
  SHOPIFY_ADMIN_ACCESS_TOKEN: string;
};

export function hasShopifyConfig(env: Env): env is ShopifyEnv {
  return env.SHOPIFY_STORE_DOMAIN !== undefined && env.SHOPIFY_ADMIN_ACCESS_TOKEN !== undefined;
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    console.error('❌ Variables de entorno inválidas:');
    console.error(JSON.stringify(result.error.flatten().fieldErrors, null, 2));
    process.exit(1);
  }
  return result.data;
}
