/**
 * `responseSchema` (Gemini's OpenAPI-subset schema) as standard JSON Schema, for
 * OpenAI's `response_format.json_schema` and Anthropic's `reply` tool.
 *
 * ── ONE SCHEMA, CONVERTED, NOT THREE WRITTEN ───────────────────────────────
 *
 * `aiSchema.ts` is the shape the chat can draw, and the validator there is the
 * contract. A second hand-written copy per provider would drift from it the
 * first time a field was added — and a field the schema does not name is a
 * field the model is not allowed to write. So the one schema is converted, by a
 * pure function a test can hold against every keyword the source uses.
 *
 * ── WHAT CHANGES ON THE WAY ────────────────────────────────────────────────
 *
 *   type: 'STRING' / 'string'     → 'string'   (Gemini also accepts upper case)
 *   nullable: true                → type: ['string', 'null']
 *   propertyOrdering              → dropped    (Gemini-only; Claude 400s on it)
 *   minItems/maxItems, minimum/maximum, minLength/maxLength, pattern, format
 *                                 → dropped    (Anthropic's structured output
 *                                    refuses numeric, string and complex array
 *                                    constraints; the validator enforces them)
 *   every object                  → additionalProperties: false
 *                                   (Anthropic requires it on every object;
 *                                    OpenAI is told `strict: false`, so it
 *                                    accepts the same schema and optional keys)
 *
 * `required` is kept as written: the schema has optional fields on purpose (one
 * block object with every block type's fields), and `strict: false` on OpenAI is
 * what lets those stay optional rather than forcing every key into `required`.
 *
 * Unknown keywords are DROPPED rather than passed through: Claude Opus/Sonnet 5.6
 * answer a keyword that is not JSON Schema with a 400, and a 400 is the whole
 * chat failing for a schema detail the user cannot see.
 */

type Rec = Record<string, unknown>;

const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Keywords copied as they are (their values hold no nested schema). */
const COPIED = ['description', 'enum', 'const', 'title'] as const;

export function toJsonSchema(input: unknown): Rec {
  if (!isRec(input)) return {};
  const out: Rec = {};

  const rawType = typeof input.type === 'string' ? input.type.toLowerCase() : undefined;
  if (rawType) out.type = input.nullable === true ? [rawType, 'null'] : rawType;

  for (const keyword of COPIED) {
    if (input[keyword] !== undefined) out[keyword] = input[keyword];
  }
  // An enum on a nullable field must also allow the null it is typed with.
  if (input.nullable === true && Array.isArray(out.enum) && !out.enum.includes(null)) {
    out.enum = [...out.enum, null];
  }

  if (isRec(input.properties)) {
    const properties: Rec = {};
    for (const [name, schema] of Object.entries(input.properties)) {
      properties[name] = toJsonSchema(schema);
    }
    out.properties = properties;
  }
  if (Array.isArray(input.required)) {
    const names = isRec(out.properties) ? Object.keys(out.properties) : [];
    out.required = input.required.filter(
      (name): name is string => typeof name === 'string' && names.includes(name),
    );
  }
  if (input.items !== undefined) out.items = toJsonSchema(input.items);
  if (Array.isArray(input.anyOf)) out.anyOf = input.anyOf.map(toJsonSchema);

  if (rawType === 'object' || out.properties !== undefined) {
    if (out.type === undefined) out.type = 'object';
    if (out.properties === undefined) out.properties = {};
    out.additionalProperties = false;
  }
  return out;
}
