import { describe, expect, it } from 'vitest';

import { responseSchema } from './aiSchema';
import { toJsonSchema } from './jsonSchema';

/**
 * The one schema, converted for OpenAI and Claude. What matters is what the
 * providers refuse: Claude Opus/Sonnet 5.6 answer an unknown keyword with a 400,
 * and Anthropic's JSON outputs refuse numeric, string and array constraints and
 * any object without `additionalProperties: false` — so a single stray keyword
 * is the whole chat failing.
 */

/** The keywords standard JSON Schema output may contain, and nothing else. */
const ALLOWED = new Set([
  'type',
  'description',
  'enum',
  'const',
  'title',
  'properties',
  'required',
  'items',
  'anyOf',
  'additionalProperties',
]);

type Rec = Record<string, unknown>;

/** Every schema node in a converted tree (properties' values, items, anyOf). */
function nodes(schema: Rec): Rec[] {
  const out: Rec[] = [schema];
  if (schema.properties) {
    for (const child of Object.values(schema.properties as Rec)) out.push(...nodes(child as Rec));
  }
  if (schema.items) out.push(...nodes(schema.items as Rec));
  if (Array.isArray(schema.anyOf)) for (const child of schema.anyOf) out.push(...nodes(child));
  return out;
}

describe('toJsonSchema', () => {
  it('lower-cases Gemini’s upper-case types', () => {
    expect(
      toJsonSchema({
        type: 'OBJECT',
        properties: { n: { type: 'INTEGER' }, s: { type: 'STRING' } },
      }),
    ).toEqual({
      type: 'object',
      properties: { n: { type: 'integer' }, s: { type: 'string' } },
      additionalProperties: false,
    });
  });

  it('turns `nullable` into a type list, and lets a nullable enum hold null', () => {
    expect(toJsonSchema({ type: 'string', nullable: true })).toEqual({ type: ['string', 'null'] });
    expect(toJsonSchema({ type: 'string', nullable: true, enum: ['a', 'b'] })).toEqual({
      type: ['string', 'null'],
      enum: ['a', 'b', null],
    });
  });

  it('drops Gemini-only and constraint keywords', () => {
    const out = toJsonSchema({
      type: 'array',
      minItems: 1,
      maxItems: 4,
      items: {
        type: 'object',
        propertyOrdering: ['a'],
        properties: {
          a: { type: 'number', minimum: 0, maximum: 9, format: 'double' },
          b: { type: 'string', minLength: 1, maxLength: 9, pattern: '^x' },
        },
      },
    });
    expect(out).toEqual({
      type: 'array',
      items: {
        type: 'object',
        properties: { a: { type: 'number' }, b: { type: 'string' } },
        additionalProperties: false,
      },
    });
  });

  it('keeps descriptions, enums and only the `required` names that exist', () => {
    expect(
      toJsonSchema({
        type: 'object',
        properties: { a: { type: 'string', description: 'A', enum: ['x'] } },
        required: ['a', 'ghost'],
      }),
    ).toEqual({
      type: 'object',
      properties: { a: { type: 'string', description: 'A', enum: ['x'] } },
      required: ['a'],
      additionalProperties: false,
    });
  });

  it('reads garbage as an empty schema rather than throwing', () => {
    expect(toJsonSchema(null)).toEqual({});
    expect(toJsonSchema('object')).toEqual({});
  });

  describe('on the real responseSchema', () => {
    const out = toJsonSchema(responseSchema);

    it('uses only standard keywords, everywhere', () => {
      const stray = nodes(out).flatMap((node) => Object.keys(node).filter((k) => !ALLOWED.has(k)));
      expect(stray).toEqual([]);
    });

    it('closes every object with additionalProperties: false', () => {
      const objects = nodes(out).filter((node) => node.type === 'object');
      expect(objects.length).toBeGreaterThan(8);
      for (const node of objects) expect(node.additionalProperties).toBe(false);
    });

    it('keeps every field the validator reads, so the model may still write it', () => {
      const block = (out.properties as Rec).blocks as Rec;
      const item = block.items as Rec;
      expect(Object.keys(item.properties as Rec)).toEqual(
        Object.keys(responseSchema.properties.blocks.items.properties),
      );
      expect(((item.properties as Rec).type as Rec).enum).toEqual([
        'text',
        'summary',
        'routine_proposal',
        'sequence_proposal',
        'changes_proposal',
      ]);
      expect(out.required).toEqual(['blocks']);
    });

    it('does not change the source schema Gemini still gets', () => {
      expect(responseSchema.properties.blocks.minItems).toBe(1);
      expect(responseSchema.properties.blocks.items.propertyOrdering[0]).toBe('type');
    });
  });
});
