/**
 * A catalogue as an A2UI v1.0 catalogue definition (`catalog_definition.json`), generated from its
 * entries — never hand-kept, so what we tell A2UI peers, what models are taught and what the parser
 * accepts are one list.
 *
 * **What the schema checks, and what it leaves to the parser.** On the wire, any of our props may be a
 * literal or an A2UI dynamic value (a formula becomes `{"@call":"expr"}`), so each prop is declared as a
 * `DynamicValue` with its name, its description and whether it is required; unknown props are refused.
 * The exact value rules (ranges, enums, lenient spellings) stay where they are enforced on receipt — our
 * zod schemas in the parser — rather than being duplicated in a second, drifting language. Each prop does
 * carry its rule as a one-line `description` ("one of: low, medium, high"), read from the same zod schema:
 * a description never fails validation, so a formula is still allowed, but a model reading the catalogue
 * learns what the parser will refuse. Without it, an app's own enum was invisible to the agent and every
 * value it guessed dropped the whole component (found live on the BankingOS loan desk, 2026-12-10). Buttons are
 * declared in full: every `action` must be a valid A2UI action naming a declared function.
 */

import { componentName, type Catalog, type CatalogEntry } from './catalog';

const COMMON = 'common_types.json#/$defs/';

/** Our renderer-only functions, and `openUrl` (declared here too, so a LigaX surface needs one catalogue). */
const FUNCTIONS: Record<string, Record<string, unknown>> = {
  expr: fn(
    'A LigaX formula over the data model (`emi * 12`, `pmt(rate/1200, months, loan)`): identifiers name /key values and derived values; no code runs.',
    'any',
    {
      properties: { source: { type: 'string', maxLength: 500 } },
      required: ['source'],
    },
  ),
  template: fn('Text with {{formula}} placeholders, filled from the data model.', 'string', {
    properties: { text: { type: 'string', maxLength: 4000 } },
    required: ['text'],
  }),
  set: fn('Sets data-model values (literals or formulas). Renderer only.', 'void', {
    properties: { values: { type: 'object' } },
    required: ['values'],
  }),
  copy: fn('Copies text to the clipboard. Renderer only.', 'void', {
    properties: { text: { $ref: `${COMMON}DynamicString` } },
    required: ['text'],
  }),
  run: fn('Plays a simulated workflow (a steps or flow component). Renderer only.', 'void', {
    properties: { target: { type: 'string' } },
  }),
  goto: fn(
    'Switches a tabs component to a tab, or scrolls a part into view. Renderer only.',
    'void',
    {
      properties: { target: { type: 'string' }, tab: { type: 'integer', minimum: 0 } },
    },
  ),
  reset: fn('Restores the generated values. Renderer only.', 'void'),
  undo: fn('Reverts the last change. Renderer only.', 'void'),
  expand: fn('Opens the surface in a larger panel. Renderer only.', 'void'),
  openUrl: {
    ...fn(
      'Opens an https URL after showing its destination (requires user activation; the host may restrict hosts).',
      'void',
      {
        properties: {
          url: {
            oneOf: [
              { type: 'string', format: 'uri' },
              { $ref: `${COMMON}DataBinding` },
              { $ref: `${COMMON}FunctionCall` },
            ],
          },
        },
        required: ['url'],
      },
    ),
    requiresUserActivation: true,
  },
};

function fn(
  description: string,
  returnType: string,
  args?: { properties: Record<string, unknown>; required?: string[] },
): Record<string, unknown> {
  return {
    type: 'object',
    description,
    returnType,
    properties: {
      '@call': { const: '' },
      ...(args ? { args: { type: 'object', ...args, unevaluatedProperties: false } } : {}),
    },
    required: args?.required?.length ? ['@call', 'args'] : ['@call'],
  };
}

/** Whether a prop may be left out (its schema accepts `undefined`). */
function optional(schema: unknown): boolean {
  return (schema as { safeParse: (v: unknown) => { success: boolean } }).safeParse(undefined)
    .success;
}

const BUTTONS = {
  type: 'array',
  items: {
    type: 'object',
    properties: {
      label: { $ref: `${COMMON}DynamicString` },
      variant: { enum: ['primary', 'secondary', 'ghost'] },
      tone: { enum: ['danger'] },
      confirm: { $ref: `${COMMON}DynamicString` },
      /** LigaX: an `ask` that sends every value, including ones added later (its context lists today's). */
      include: { const: 'all' },
      action: { $ref: `${COMMON}Action` },
    },
    required: ['label', 'action'],
    additionalProperties: false,
  },
};

function componentSchema(entry: CatalogEntry): Record<string, unknown> {
  const name = componentName(entry);
  const properties: Record<string, unknown> = { component: { const: name } };
  const required = ['component'];
  for (const [key, schema] of Object.entries(entry.props.shape)) {
    let wire = key;
    const rule = entry.propRules?.[key];
    let definition: Record<string, unknown> = {
      $ref: `${COMMON}DynamicValue`,
      ...(rule ? { description: rule } : {}),
    };
    if (key === 'c') {
      wire = 'children';
      definition = { $ref: `${COMMON}ChildList` };
    } else if (key === 'bind') {
      wire = entry.input ? 'value' : 'bind';
      definition = { $ref: `${COMMON}DataBinding` };
    } else if (
      (key === 'items' && entry.type === 'actions') ||
      (key === 'rowActions' && entry.type === 'table')
    )
      definition = BUTTONS;
    else if (key === 'tabs' && entry.container === 'tabs')
      definition = {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            label: { $ref: `${COMMON}DynamicString` },
            children: { $ref: `${COMMON}ChildList` },
          },
          required: ['label', 'children'],
        },
      };
    properties[wire] = definition;
    if (!optional(schema)) required.push(wire);
  }
  properties.visible = { $ref: `${COMMON}DynamicBoolean` };
  // An app component validated by a Standard Schema has no shape we can read: any prop may be sent,
  // and the app's own schema decides when it arrives.
  if (entry.category === 'custom' && Object.keys(entry.props.shape).length === 0)
    return {
      type: 'object',
      description: entry.summary,
      properties,
      required,
      additionalProperties: { $ref: `${COMMON}DynamicValue` },
    };
  // Shaped like the basic catalogue's entries: the message envelope (`Component`) applies
  // `unevaluatedProperties: false` over this and `ComponentCommon` together, which refuses unknown
  // props while still seeing `id` and the `@` fields the envelope declares.
  return { type: 'object', description: entry.summary, properties, required };
}

export interface A2uiCatalogDefinition {
  $schema: string;
  catalogId: string;
  protocolVersion: '1.0';
  title?: string;
  instructions?: string;
  components: Record<string, Record<string, unknown>>;
  functions: Record<string, Record<string, unknown>>;
  $defs: { anyComponent: Record<string, unknown>; anyFunction: Record<string, unknown> };
}

/** The A2UI catalogue definition of `catalog`. */
export function a2uiCatalog(catalog: Catalog): A2uiCatalogDefinition {
  const components: Record<string, Record<string, unknown>> = {};
  for (const entry of catalog.entries.values())
    components[componentName(entry)] = componentSchema(entry);
  const functions: Record<string, Record<string, unknown>> = {};
  for (const [name, definition] of Object.entries(FUNCTIONS)) {
    const props = definition.properties as Record<string, unknown>;
    functions[name] = { ...definition, properties: { ...props, '@call': { const: name } } };
  }
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    catalogId: catalog.id,
    protocolVersion: '1.0',
    ...(catalog.title !== undefined ? { title: catalog.title } : {}),
    ...(catalog.instructions !== undefined ? { instructions: catalog.instructions } : {}),
    components,
    functions,
    $defs: {
      anyComponent: {
        oneOf: Object.keys(components).map((name) => ({ $ref: `#/components/${name}` })),
      },
      anyFunction: {
        oneOf: Object.keys(functions).map((name) => ({ $ref: `#/functions/${name}` })),
      },
    },
  };
}
