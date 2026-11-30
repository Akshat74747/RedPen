// Minimal JSON Schema subset validator (pure, no deps).
// Supports: type (object, array, string, number, integer, boolean), enum,
// properties, required, items, minItems, maxItems.
// Used to check every model response before it is trusted (plan section 8).

export interface JsonSchema {
  type?: 'object' | 'array' | 'string' | 'number' | 'integer' | 'boolean';
  enum?: readonly (string | number)[];
  properties?: Record<string, JsonSchema>;
  required?: readonly string[];
  items?: JsonSchema;
  minItems?: number;
  maxItems?: number;
  description?: string;
}

export function validateSchema(value: unknown, schema: JsonSchema, path = '$'): string[] {
  const errors: string[] = [];
  const t = schema.type;
  if (t === 'object') {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      return [`${path}: expected object`];
    }
    const obj = value as Record<string, unknown>;
    for (const key of schema.required ?? []) {
      if (!(key in obj) || obj[key] === undefined || obj[key] === null) errors.push(`${path}.${key}: required`);
    }
    for (const [key, sub] of Object.entries(schema.properties ?? {})) {
      if (obj[key] !== undefined && obj[key] !== null) errors.push(...validateSchema(obj[key], sub, `${path}.${key}`));
    }
  } else if (t === 'array') {
    if (!Array.isArray(value)) return [`${path}: expected array`];
    if (schema.minItems !== undefined && value.length < schema.minItems) errors.push(`${path}: too few items`);
    if (schema.maxItems !== undefined && value.length > schema.maxItems) errors.push(`${path}: too many items`);
    if (schema.items) value.forEach((v, i) => errors.push(...validateSchema(v, schema.items!, `${path}[${i}]`)));
  } else if (t === 'string') {
    if (typeof value !== 'string') return [`${path}: expected string`];
  } else if (t === 'number') {
    if (typeof value !== 'number' || !Number.isFinite(value)) return [`${path}: expected number`];
  } else if (t === 'integer') {
    if (typeof value !== 'number' || !Number.isInteger(value)) return [`${path}: expected integer`];
  } else if (t === 'boolean') {
    if (typeof value !== 'boolean') return [`${path}: expected boolean`];
  }
  if (schema.enum && !schema.enum.includes(value as string | number)) {
    errors.push(`${path}: not one of ${schema.enum.join(', ')}`);
  }
  return errors;
}

/** Parse model text as JSON, tolerating ```json fences. Returns undefined on failure. */
export function parseModelJson(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    return JSON.parse(trimmed);
  } catch {
    return undefined;
  }
}
