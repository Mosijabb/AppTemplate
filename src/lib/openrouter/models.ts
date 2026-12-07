/**
 * Central catalogue of model IDs this application knows how to use.
 *
 * The template deliberately ships **no vendor-specific default**. The default
 * is whatever `OPENROUTER_DEFAULT_MODEL` says, and the first entry of
 * `OPENROUTER_ALLOWED_MODELS` is the fallback so the app always has something
 * valid to send.
 *
 * Capabilities (vision, tool calling, streaming, structured output, context
 * window) vary enormously per model and change over time, so we deliberately do
 * not encode them here: probing a model's capabilities costs an API call and
 * the catalogue would rot immediately. The provider's `/models` endpoint is the
 * source of truth when a feature needs them (see `models.getModel`).
 */

/** A model ID in the `vendor/model` form OpenRouter uses. */
export type OpenRouterModelId = string & { readonly __brand: "OpenRouterModelId" };

/**
 * Placeholder family members used by the template's allowlist defaults.
 *
 * These are well-known, currently-supported OpenRouter router IDs. They are
 * **configuration**, not application code: the app must not assume they are
 * present on every deployment. Anything that needs a concrete model reads it
 * from config and validates it against the allowlist.
 */
/**
 * The allowlist used when `OPENROUTER_ALLOWED_MODELS` is unset.
 *
 * Only `openrouter/free` (routes to free-tier models). `openrouter/auto` used
 * to be included, but it can route to any paid model, so an operator who
 * forgot to configure an allowlist silently exposed the whole paid catalogue.
 * `auto` (or any paid model) is now only available when explicitly listed.
 */
export const DEFAULT_MODEL_FALLBACK = toModelIdList(["openrouter/free"]);

/**
 * The full allowlist: default first, so the first entry is a sane fallback.
 *
 * `OPENROUTER_ALLOWED_MODELS` must list every ID; anything not listed is
 * rejected server-side, so the browser can never steer the request to a model
 * the operator did not approve.
 */
export function resolveAllowedModels(
  allowedFromEnv: string | null | undefined,
  fallback: readonly string[] = DEFAULT_MODEL_FALLBACK
): string[] {
  const fromEnv = (allowedFromEnv ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);

  // An explicit allowlist is authoritative: it is never widened with the
  // fallback IDs. (It used to be, which silently allowed `openrouter/auto` —
  // a router that can pick any paid model — on every deployment.) The
  // fallback applies only when the operator configured nothing.
  const source = fromEnv.length > 0 ? fromEnv : fallback;
  // De-duplicate while preserving order.
  const unique = Array.from(new Set(source));
  return unique.length > 0 ? unique : [...DEFAULT_MODEL_FALLBACK];
}

/** Brand an untrusted string as an OpenRouter model ID. */
export function toModelId(value: string): OpenRouterModelId {
  return value as OpenRouterModelId;
}

/** Brand each entry of a string list as model IDs. */
export function toModelIdList(values: readonly string[]): readonly OpenRouterModelId[] {
  return values.map(toModelId);
}

/** A predicate: does `model` sit inside `allowedModels`? */
export function isModelAllowed(
  model: string,
  allowedModels: readonly string[]
): boolean {
  return allowedModels.includes(model);
}
