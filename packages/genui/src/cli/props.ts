/**
 * Reads an existing component's `XProps` interface (or `type XProps = { … }`) well enough to draft a
 * catalogue entry. Deliberately tolerant and deliberately small: it is not a TypeScript parser, it
 * reads the common shapes (string, number, boolean, string-literal unions, optional `?`, arrays of
 * those) and leaves everything else as `z.unknown()` with a TODO, because a wrong guess that looks
 * right is worse than an honest gap the developer fills in.
 */

export interface DraftProp {
  name: string;
  optional: boolean;
  /** The zod expression for the prop, e.g. `z.enum(['a', 'b'])`. */
  zod: string;
  /** Set when the type could not be read: the original type text, for the TODO comment. */
  todo?: string;
}

export interface DraftComponent {
  /** `ProductCard` for `ProductCardProps`. */
  name: string;
  props: DraftProp[];
  /** The interface `extends` something whose props are not read. */
  extendsOther?: string;
  /** Members that were skipped (methods, index signatures, quoted names). */
  skipped: string[];
}

const PROP_NAME = /^[A-Za-z_][A-Za-z0-9_]{0,39}$/;

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

/** The text between the brace at `open` and its partner, or null when it never closes. */
function braced(source: string, open: number): string | null {
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    const ch = source[i];
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return source.slice(open + 1, i);
    }
  }
  return null;
}

/** Split on `;`, `,` or newlines that sit outside any brackets, so nested types stay whole. */
function members(body: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let current = '';
  for (const ch of body) {
    if ('{[(<'.includes(ch)) depth++;
    else if ('}])>'.includes(ch)) depth = Math.max(0, depth - 1);
    if (depth === 0 && (ch === ';' || ch === ',' || ch === '\n')) {
      if (current.trim()) out.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  if (current.trim()) out.push(current.trim());
  // A type that continues on the next line (`status:\n | 'a'\n | 'b'`) is joined back on.
  const joined: string[] = [];
  for (const part of out) {
    if (joined.length && (part.startsWith('|') || joined[joined.length - 1]!.endsWith(':')))
      joined[joined.length - 1] += ' ' + part;
    else joined.push(part);
  }
  return joined;
}

const quote = (value: string) => `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

/** One type as zod, or null when it is not one of the shapes this reads. */
function scalarZod(type: string): string | null {
  const t = type.trim();
  if (t === 'string') return 'z.string()';
  if (t === 'number') return 'z.number()';
  if (t === 'boolean') return 'z.boolean()';
  const literals = t
    .replace(/^\(|\)$/g, '')
    .split('|')
    .map((part) => part.trim())
    .filter(Boolean);
  if (literals.length && literals.every((part) => /^(['"])[^'"]*\1$/.test(part))) {
    const values = literals.map((part) => part.slice(1, -1));
    return values.length === 1
      ? `z.literal(${quote(values[0]!)})`
      : `z.enum([${values.map(quote).join(', ')}])`;
  }
  return null;
}

function typeZod(type: string): string | null {
  const t = type.trim();
  const array = /^(?:readonly\s+)?(.+)\[\]$/.exec(t) ?? /^(?:Readonly)?Array<(.+)>$/.exec(t);
  if (array) {
    const inner = scalarZod(array[1]!);
    return inner ? `z.array(${inner})` : null;
  }
  return scalarZod(t);
}

function readMember(text: string): DraftProp | { skipped: string } {
  const member = /^(?:readonly\s+)?([A-Za-z_$][\w$]*|'[^']*'|"[^"]*")(\?)?\s*:\s*([\s\S]+)$/.exec(
    text,
  );
  if (!member) return { skipped: text };
  const [, rawName, question, rawType] = member;
  const name = rawName!;
  if (!PROP_NAME.test(name)) return { skipped: text };
  // `x: T | undefined` is the same as `x?: T` for what a model may leave out.
  const parts = rawType!
    .trim()
    .replace(/^\|/, '')
    .split('|')
    .map((p) => p.trim());
  const withoutUndefined = parts.filter((p) => p !== 'undefined' && p !== 'null');
  const optional = !!question || withoutUndefined.length < parts.length;
  const type = withoutUndefined.join(' | ');
  const zod = typeZod(type);
  return zod
    ? { name, optional, zod }
    : { name, optional, zod: 'z.unknown()', todo: type.replace(/\s+/g, ' ') };
}

/**
 * The first `XProps` declaration in a file, preferring one named after the file
 * (`ProductCard.tsx` → `ProductCardProps`). Null when the file declares none.
 */
export function findPropsDeclaration(source: string, fileStem = ''): DraftComponent | null {
  const clean = stripComments(source);
  const pattern =
    /(?:export\s+)?(?:interface\s+([A-Z][A-Za-z0-9]*)Props\s*(?:<[^>{]*>)?\s*(extends\s+[^{]+)?\{|type\s+([A-Z][A-Za-z0-9]*)Props\s*(?:<[^>{]*>)?\s*=\s*\{)/g;
  const found: { name: string; open: number; extendsOther?: string }[] = [];
  for (const match of clean.matchAll(pattern)) {
    const name = match[1] ?? match[3]!;
    const open = match.index! + match[0].length - 1;
    found.push({
      name,
      open,
      ...(match[2] ? { extendsOther: match[2].replace(/^extends\s+/, '').trim() } : {}),
    });
  }
  if (!found.length) return null;
  const pick = found.find((f) => f.name === fileStem) ?? found[0]!;
  const body = braced(clean, pick.open);
  if (body === null) return null;
  const props: DraftProp[] = [];
  const skipped: string[] = [];
  for (const text of members(body)) {
    const read = readMember(text);
    if ('skipped' in read) skipped.push(read.skipped.replace(/\s+/g, ' '));
    else props.push(read);
  }
  return {
    name: pick.name,
    props,
    skipped,
    ...(pick.extendsOther ? { extendsOther: pick.extendsOther } : {}),
  };
}

/** How a file exports its component, for the import line in the generated chat. */
export function exportStyle(source: string, name: string): 'named' | 'default' | 'unknown' {
  const clean = stripComments(source);
  const named = new RegExp(
    `export\\s+(?:const|let|function|class)\\s+${name}\\b|export\\s*\\{[^}]*\\b${name}\\b[^}]*\\}`,
  );
  if (named.test(clean)) return 'named';
  if (/export\s+default\b/.test(clean)) return 'default';
  return 'unknown';
}
