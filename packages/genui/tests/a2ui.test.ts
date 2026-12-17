/**
 * A2UI v1.0 conformance (AT-6) and the round trip.
 *
 * - Every message we emit validates against the **official** v1.0 schemas (vendored, unchanged, in
 *   `a2ui-spec/`), with the LigaX catalogue's own generated catalogue JSON as the component schema.
 * - Every official basic-catalogue example processes into a surface we draw.
 * - A ligax-ui surface → A2UI → back is the same surface (components, props, children, conditions,
 *   state, formulas, header).
 * - Unsupported catalogues draw nothing and report an `error` that is itself schema-valid.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Ajv2020 } from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { describe, expect, test } from 'vitest';

import {
  A2UI_MESSAGE_MAX_BYTES,
  A2uiSurfaceProcessor,
  BASIC_CATALOG_ID,
  actionMessage,
  compileToA2ui,
  pointerKey,
  rendererCapabilities,
  type A2uiServerMessage,
} from '../src/a2ui';
import { a2uiCatalog } from '../src/catalog-json';
import { LIGAX_CATALOG } from '../src/catalog';
import { defineCatalog } from '../src/define-catalog';
import { z } from 'zod';
import { UI_PATTERNS } from '../src/catalog-prompt';
import { parseSurface, type SurfaceDefinition } from '../src/parse-pure';
import { EMPTY_RUNTIME, resolveValues } from '../src/store-pure';

const SPEC = fileURLToPath(new URL('./a2ui-spec/', import.meta.url));
const FIXTURES = fileURLToPath(new URL('./__fixtures__/', import.meta.url));
const json = (path: string) => JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>;
const PLACEHOLDER = 'https://a2ui.org/specification/v1_0/catalog.json';

/** A validator for one catalogue: the spec's message schemas resolve `catalog.json` to it. */
function validatorFor(catalog: Record<string, unknown>) {
  // The spec's schemas carry their own keywords (`returnType`, `allowedParents`, …): not strict.
  const ajv = new Ajv2020({ strict: false, allErrors: true });
  addFormats.default(ajv);
  for (const name of [
    'common_types',
    'catalog_definition',
    'renderer_capabilities',
    'renderer_to_agent',
    'agent_to_renderer',
  ])
    ajv.addSchema(json(`${SPEC}json/${name}.json`));
  ajv.addSchema({ ...catalog, $id: PLACEHOLDER });
  const check = (id: string) => (value: unknown) => {
    const validate = ajv.getSchema(id)!;
    const ok = validate(value);
    return ok ? [] : (validate.errors ?? []).map((e) => `${e.instancePath} ${e.message}`);
  };
  return {
    serverMessage: check('https://a2ui.org/specification/v1_0/agent_to_renderer.json'),
    clientMessage: check('https://a2ui.org/specification/v1_0/renderer_to_agent.json'),
    capabilities: check('https://a2ui.org/specification/v1_0/renderer_capabilities.json'),
    catalogDefinition: check('https://a2ui.org/specification/v1_0/catalog_definition.json'),
  };
}

const basic = validatorFor(json(`${SPEC}basic/catalog.json`));
const ligax = validatorFor(a2uiCatalog(LIGAX_CATALOG) as unknown as Record<string, unknown>);

const examples = readdirSync(`${SPEC}basic/examples`)
  .filter((f) => f.endsWith('.json'))
  .map((f) => ({
    file: f,
    messages: json(`${SPEC}basic/examples/${f}`).messages as A2uiServerMessage[],
  }));

/** Our sources that parse with no errors: the worked patterns and the clean fixtures. */
const sources: { name: string; source: string }[] = [
  ...UI_PATTERNS.map((p) => ({ name: p.name, source: p.source })),
  ...readdirSync(FIXTURES)
    .filter((f) => f.endsWith('.jsonl'))
    .map((f) => ({ name: f, source: readFileSync(`${FIXTURES}${f}`, 'utf8') }))
    .filter(({ source }) => !parseSurface(source).issues.some((i) => i.level === 'error')),
];

/** `include: []` sends nothing, exactly like no `include` (`includedValues`); A2UI has one spelling. */
function sameMeaning(props: Record<string, unknown>): Record<string, unknown> {
  if (!Array.isArray(props.items)) return props;
  return {
    ...props,
    items: (props.items as Record<string, unknown>[]).map(({ include, ...item }) =>
      Array.isArray(include) && include.length === 0
        ? item
        : { ...item, ...(include !== undefined ? { include } : {}) },
    ),
  };
}

/** What the renderer draws, stripped of bookkeeping (line numbers, versions, completeness). */
function drawn(d: SurfaceDefinition) {
  return {
    title: d.title,
    subtitle: d.subtitle,
    display: d.display,
    h: d.h,
    state: d.state,
    derive: d.derive,
    components: Object.fromEntries(
      d.order.map((id) => {
        const n = d.components[id]!;
        return [
          id,
          { type: n.type, props: sameMeaning(n.props), children: n.children, when: n.when },
        ];
      }),
    ),
  };
}

describe('the official schemas, and our harness', () => {
  test('every official basic example is valid (the harness reads the spec right)', () => {
    expect(examples.length).toBeGreaterThanOrEqual(40);
    for (const { file, messages } of examples)
      for (const message of messages) expect(basic.serverMessage(message), file).toEqual([]);
  });

  test('the LigaX catalogue JSON is a valid A2UI catalogue definition', () => {
    expect(ligax.catalogDefinition(a2uiCatalog(LIGAX_CATALOG))).toEqual([]);
  });
});

describe('compiling ligax-ui to A2UI (AT-6)', () => {
  test.each(sources)(
    '$name: every message validates against the official schemas',
    ({ source }) => {
      const messages = compileToA2ui(parseSurface(source));
      expect(messages[0]).toHaveProperty('createSurface');
      for (const message of messages) expect(ligax.serverMessage(message)).toEqual([]);
    },
  );

  test.each(sources)('$name: A2UI → back is the same surface', ({ source }) => {
    const original = parseSurface(source);
    const processor = new A2uiSurfaceProcessor();
    processor.applyAll(compileToA2ui(original));
    const back = processor.surface(original.id)!;
    expect(back, 'a surface came back').toBeDefined();
    expect(drawn(back.definition)).toEqual(drawn(original));
    expect(processor.takeErrors()).toEqual([]);
  });

  test('values computed on the way back match the original (the loan EMI)', () => {
    const source = UI_PATTERNS[0]!.source;
    const original = parseSurface(source);
    const processor = new A2uiSurfaceProcessor();
    processor.applyAll(compileToA2ui(original));
    const back = processor.surface(original.id)!.definition;
    expect(resolveValues(back, EMPTY_RUNTIME).values).toEqual(
      resolveValues(original, EMPTY_RUNTIME).values,
    );
  });

  test('ask buttons become A2UI events with their values as context; links become openUrl', () => {
    const def = parseSurface(
      [
        '{"v":1,"id":"t","state":{"loan":5}}',
        '{"derive":{"twice":"loan*2"}}',
        '{"id":"root","t":"actions","items":[{"label":"Ask","do":"ask","include":["loan","twice"]},{"label":"Docs","do":"link","href":"https://example.com/a"}]}',
      ].join('\n'),
    );
    const update = compileToA2ui(def).find((m) => 'updateComponents' in m) as Extract<
      A2uiServerMessage,
      { updateComponents: unknown }
    >;
    const items = update.updateComponents.components[0]!.items as Record<string, unknown>[];
    expect(items[0]!.action).toEqual({
      event: {
        name: 'ask',
        context: {
          loan: { '@path': '/loan' },
          twice: { '@call': 'expr', args: { source: 'twice' } },
        },
      },
    });
    expect(items[1]!.action).toEqual({
      functionCall: { '@call': 'openUrl', args: { url: 'https://example.com/a' } },
    });
  });
});

describe('processing A2UI from any agent', () => {
  test.each(examples)('$file: draws a surface', ({ messages }) => {
    const processor = new A2uiSurfaceProcessor();
    processor.applyAll(messages);
    const [surface] = processor.surfaces();
    expect(surface).toBeDefined();
    expect(surface!.definition.order.length).toBeGreaterThan(0);
    // Every error we send back is itself a valid A2UI message.
    for (const error of processor.takeErrors()) expect(basic.clientMessage(error)).toEqual([]);
  });

  test('examples draw cleanly: the only parts left out are password fields', () => {
    const failures: string[] = [];
    for (const { file, messages } of examples) {
      const processor = new A2uiSurfaceProcessor();
      processor.applyAll(messages);
      for (const s of processor.surfaces())
        for (const id of s.definition.order) {
          const node = s.definition.components[id]!;
          if (node.type === 'invalid' && !node.issues?.[0]?.includes('obscured'))
            failures.push(`${file}#${id}: ${node.issues?.[0]}`);
        }
    }
    expect(failures).toEqual([]);
  });

  test('a bound Text follows the data model (contact card)', () => {
    const { messages } = examples.find((e) => e.file === 'contact-card.json')!;
    const processor = new A2uiSurfaceProcessor();
    processor.applyAll(messages);
    const def = processor.surface('gallery-contact-card')!.definition;
    expect(def.components.name!.props.text).toBe('=name');
    expect(typeof resolveValues(def, EMPTY_RUNTIME).values.name).toBe('string');
  });

  test('nested paths map to flat keys and back to their pointers', () => {
    const processor = new A2uiSurfaceProcessor({ catalogs: [] });
    processor.applyAll([
      {
        version: '1.0',
        createSurface: {
          surfaceId: 'Profile_1',
          catalogId: BASIC_CATALOG_ID,
          dataModel: { user: { name: 'Ada' } },
        },
      },
      {
        version: '1.0',
        updateComponents: {
          surfaceId: 'Profile_1',
          components: [
            { id: 'root', component: 'TextField', label: 'Name', value: { '@path': '/user/name' } },
          ],
        },
      },
    ]);
    const s = processor.surface('Profile_1')!;
    expect(s.definition.id).toBe('profile-1');
    const key = pointerKey('/user/name');
    expect(s.definition.state[key]).toBe('Ada');
    expect(s.definition.paths?.[key]).toBe('/user/name');
    expect(processor.dataModelFor('Profile_1', { [key]: 'Grace' })).toEqual({
      user: { name: 'Grace' },
    });
  });

  test('any surface id becomes a kebab-case id, quickly even when hostile', () => {
    const slugOf = (surfaceId: string) => {
      const processor = new A2uiSurfaceProcessor({ catalogs: [] });
      processor.applyAll([
        { version: '1.0', createSurface: { surfaceId, catalogId: BASIC_CATALOG_ID } },
        {
          version: '1.0',
          updateComponents: {
            surfaceId,
            components: [{ id: 'root', component: 'Text', text: 'Hi' }],
          },
        },
      ]);
      return processor.surface(surfaceId)!.definition.id;
    };
    expect(slugOf('--Weird id!!--')).toBe('weird-id');
    expect(slugOf('9 lives')).toBe('s-9-lives');
    expect(slugOf(`a${'b'.repeat(60)}`)).toHaveLength(48);
    // A long run of dashes used to backtrack quadratically (CodeQL js/polynomial-redos).
    const started = performance.now();
    expect(slugOf(`${'-'.repeat(50_000)}x${'-'.repeat(50_000)}!`)).toBe('x');
    expect(performance.now() - started).toBeLessThan(500);
  });

  test('a list template draws one copy per item, reading its own item', () => {
    const processor = new A2uiSurfaceProcessor({ catalogs: [] });
    processor.applyAll([
      {
        version: '1.0',
        createSurface: {
          surfaceId: 'list',
          catalogId: BASIC_CATALOG_ID,
          dataModel: { items: [{ name: 'A' }, { name: 'B' }] },
          components: [
            { id: 'root', component: 'Column', children: { componentId: 'row', path: '/items' } },
            { id: 'row', component: 'Text', text: { '@path': 'name' } },
          ],
        },
      },
    ]);
    const def = processor.surface('list')!.definition;
    expect(def.components.root!.children).toEqual(['row_0', 'row_1']);
    const values = resolveValues(def, EMPTY_RUNTIME).values;
    expect([def.components.row_0!.props.text, def.components.row_1!.props.text]).toEqual([
      `=${pointerKey('/items/0/name')}`,
      `=${pointerKey('/items/1/name')}`,
    ]);
    expect(values[pointerKey('/items/1/name')]).toBe('B');
  });
});

describe('what is refused (AT-6, AT-7)', () => {
  test('an unsupported catalogue draws nothing and reports a valid error', () => {
    const processor = new A2uiSurfaceProcessor();
    processor.apply({
      version: '1.0',
      createSurface: { surfaceId: 'x', catalogId: 'example.com:other/v1' },
    });
    processor.apply({
      version: '1.0',
      updateComponents: {
        surfaceId: 'x',
        components: [{ id: 'root', component: 'Text', text: 'hi' }],
      },
    });
    expect(processor.surfaces()).toEqual([]);
    const errors = processor.takeErrors();
    expect(errors.map((e) => e.error.code)).toEqual(['CATALOG_NOT_SUPPORTED']);
    for (const e of errors) expect(basic.clientMessage(e)).toEqual([]);
  });

  test('a component outside the catalogue costs only itself and is reported', () => {
    const processor = new A2uiSurfaceProcessor();
    processor.applyAll([
      { version: '1.0', createSurface: { surfaceId: 'y', catalogId: LIGAX_CATALOG.id } },
      {
        version: '1.0',
        updateComponents: {
          surfaceId: 'y',
          components: [
            { id: 'root', component: 'Stack', children: ['ok', 'bad'] },
            { id: 'ok', component: 'Md', text: 'Fine' },
            { id: 'bad', component: 'Teleporter' },
          ],
        },
      },
    ]);
    const def = processor.surface('y')!.definition;
    expect(def.components.ok!.type).toBe('md');
    expect(def.components.bad!.type).toBe('invalid');
    const errors = processor.takeErrors();
    expect(errors.some((e) => e.error.code === 'VALIDATION_FAILED')).toBe(true);
    for (const e of errors) expect(ligax.clientMessage(e)).toEqual([]);
  });

  test('a message over the size limit is refused before it is read', () => {
    const processor = new A2uiSurfaceProcessor();
    processor.apply({
      version: '1.0',
      createSurface: {
        surfaceId: 'big',
        catalogId: LIGAX_CATALOG.id,
        dataModel: { blob: 'x'.repeat(1024 * 1024) },
      },
    });
    expect(processor.surfaces()).toEqual([]);
    expect(processor.takeErrors()[0]!.error.code).toBe('MESSAGE_TOO_LARGE');
    expect(A2UI_MESSAGE_MAX_BYTES).toBeLessThan(1024 * 1024);
  });

  test('a password field is never drawn', () => {
    const processor = new A2uiSurfaceProcessor({ catalogs: [] });
    processor.applyAll([
      {
        version: '1.0',
        createSurface: {
          surfaceId: 'login',
          catalogId: BASIC_CATALOG_ID,
          components: [
            {
              id: 'root',
              component: 'TextField',
              label: 'Password',
              variant: 'obscured',
              value: { '@path': '/p' },
            },
          ],
        },
      },
    ]);
    expect(processor.surface('login')!.definition.components.root!.type).toBe('invalid');
  });

  test('an agent cannot call renderer functions', () => {
    const processor = new A2uiSurfaceProcessor();
    processor.apply({
      version: '1.0',
      callRendererFunction: {
        functionCallId: 'f1',
        callFunction: { '@call': 'set', catalogId: LIGAX_CATALOG.id },
      },
    });
    expect(processor.takeErrors()[0]!.error.code).toBe('FUNCTION_NOT_ALLOWED');
  });
});

describe('renderer → agent messages', () => {
  test('an action message is valid and its context is capped', () => {
    const message = actionMessage({
      name: 'ask',
      surfaceId: 'loan-lab',
      sourceComponentId: 'acts',
      context: { loan: 600000, big: 'x'.repeat(20_000) },
      userMessage: 'Recommend next steps',
      timestamp: new Date('2026-12-09T10:00:00Z'),
    });
    expect(ligax.clientMessage(message)).toEqual([]);
    expect(message.action.context).toEqual({ loan: 600000 });
  });

  test('capabilities are valid', () => {
    expect(
      ligax.capabilities(rendererCapabilities(new A2uiSurfaceProcessor().supportedCatalogIds)),
    ).toEqual([]);
  });
});

describe('an app catalogue on the wire (M3)', () => {
  const app = defineCatalog({
    id: 'acme.example:bank/v1',
    extends: LIGAX_CATALOG,
    components: {
      ApplicationCard: {
        description: 'One loan application.',
        props: z.object({ applicationId: z.string(), amount: z.number() }),
        actions: { open: 'Open it' },
      },
      Loose: {
        description: 'Validated by a Standard Schema.',
        sig: 'n',
        props: {
          '~standard': { version: 1, vendor: 't', validate: (value: unknown) => ({ value }) },
        },
      },
    },
  });
  const wire = validatorFor(a2uiCatalog(app) as unknown as Record<string, unknown>);

  test('its catalogue JSON is a valid A2UI catalogue definition', () => {
    expect(wire.catalogDefinition(a2uiCatalog(app))).toEqual([]);
  });

  test('a view using it validates against the official schemas and comes back', () => {
    const source = [
      { v: 1, id: 'desk', state: { amt: 5 } },
      { id: 'root', t: 'stack', c: ['a', 'l'] },
      { id: 'a', t: 'ApplicationCard', applicationId: 'A-1', amount: '=amt * 2' },
      { id: 'l', t: 'Loose', n: 3 },
    ]
      .map((line) => JSON.stringify(line))
      .join('\n');
    const original = parseSurface(source, { catalog: app });
    expect(original.issues).toEqual([]);
    const messages = compileToA2ui(original, { catalog: app });
    for (const message of messages) expect(wire.serverMessage(message)).toEqual([]);
    const processor = new A2uiSurfaceProcessor({ catalogs: [app] });
    processor.applyAll(messages);
    expect(processor.takeErrors()).toEqual([]);
    expect(drawn(processor.surface('desk')!.definition)).toEqual(drawn(original));
  });
});
