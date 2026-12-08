// The grid search language, following Tilde's tracing search: plain words search text, and every
// `field:value` term must hold. `repo:api` contains (text) or equals (enums), `status:running|blocked`
// any of, `-agent:Lead` none of, `title:*sandbox*` contains, `branch:factory*` starts with,
// `tokens:>1000000` compares numbers. The space parses queries into conditions; the grid
// reads (../../grid.ts) apply them.

export type SearchSuggestion = { value: string; caret: number; label: string; description: string };

export type Field = {
  key: string;
  /** The row property the server filters. */
  column: string;
  description: string;
  kind: "text" | "enum" | "number";
  /** Suggested values for enums; text fields suggest values from loaded rows. */
  values?: readonly string[];
};

export type Operator = "contains" | "does not contain" | "=" | "any of" | "none of" | "starts with" | "ends with" | ">" | ">=" | "<" | "<=";
export type Condition = { column: string; operator: Operator; values: string[] };
export type Parsed = { text: string; conditions: Condition[] };

/** Track token boundaries for both committed queries and unfinished autocomplete input. */
export function tokens(query: string) {
  const result: { text: string; start: number; end: number }[] = [];
  let start = -1,
    quoted = false,
    escaped = false;
  for (let i = 0; i < query.length; i++) {
    const ch = query[i];
    if (start === -1) {
      if (/\s/.test(ch)) continue;
      start = i;
    }
    if (escaped) {
      escaped = false;
      continue;
    }
    if (quoted && ch === "\\") {
      escaped = true;
      continue;
    }
    if (ch === '"') quoted = !quoted;
    if (!quoted && /\s/.test(ch)) {
      result.push({ text: query.slice(start, i), start, end: i });
      start = -1;
    }
  }
  if (start !== -1) result.push({ text: query.slice(start), start, end: query.length });
  return { items: result, unfinished: quoted || escaped };
}

export function unquote(value: string) {
  if (!value.startsWith('"')) {
    if (value.includes('"')) throw new Error("Put quotes around the entire filter value.");
    return value;
  }
  try {
    const parsed: unknown = JSON.parse(value);
    if (typeof parsed === "string") return parsed;
  } catch {
    /* Present a query-specific error, not a JSON parser diagnostic. */
  }
  throw new Error('Close the quoted value and escape embedded quotes with \\".');
}

/** Quote a literal whenever the query syntax would otherwise read it as structure. */
export const quote = (value: string) => (/[\s:"\\*|]/.test(value) || /^[=()<>]/.test(value) ? JSON.stringify(value) : value);

/** One `field:value` term as a server condition; throws a message for the search popup. */
export function condition(term: string, fields: Field[]): Condition {
  const negated = term.startsWith("-");
  const text = negated ? term.slice(1) : term;
  const colon = text.indexOf(":");
  const name = text.slice(0, colon).toLowerCase();
  const field = fields.find((candidate) => candidate.key === name);
  if (!field) throw new Error(`Unknown filter “${name}”. Choose a suggested field.`);
  const raw = text.slice(colon + 1);
  const value = unquote(raw);
  if (!value.trim()) throw new Error(`Enter a value after ${name}:.`);
  const build = (operator: Operator, values: string[]): Condition => ({ column: field.column, operator, values });
  const literal = raw.startsWith('"');
  if (field.kind === "number") {
    const comparison = /^(>=|<=|>|<)/.exec(value);
    const number = comparison ? value.slice(comparison[0].length).trim() : value;
    if (!/^-?\d+(\.\d+)?$/.test(number)) throw new Error(`${name}: needs a number, e.g. ${name}:>10.`);
    if (negated) throw new Error("Combine - with a text value, not a number.");
    return build((comparison?.[0] as Operator) ?? "=", [number]);
  }
  if (!literal && value.includes("|")) {
    if (field.kind === "text") throw new Error(`${name}: matches text; use one value.`);
    return build(negated ? "none of" : "any of", value.split("|").filter(Boolean));
  }
  if (!literal && value.includes("*")) {
    const starts = value.endsWith("*");
    const ends = value.startsWith("*");
    const inner = value.replace(/^\*+|\*+$/g, "");
    if (!inner || inner.includes("*")) throw new Error("Use *text*, text* or *text; quote a literal asterisk.");
    if (negated && !(starts && ends)) throw new Error("Combine - with *text* to exclude.");
    if (starts && ends) return build(negated ? "does not contain" : "contains", [inner]);
    return build(starts ? "starts with" : "ends with", [inner]);
  }
  if (field.kind === "text") return build(negated ? "does not contain" : "contains", [value]);
  return build(negated ? "none of" : "=", [value]);
}

/**
 * Bare words become free text: the server matches rows holding every word, each as the start of
 * a word (`stit ref` finds "StitchRefundError"... "refund"); a substring needs `title:*tch*`.
 * Every other term must be a valid condition.
 */
export function parseQuery(query: string, fields: Field[]): Parsed {
  if (query.length > 8192) throw new Error("Search is too long.");
  const scanned = tokens(query);
  if (scanned.unfinished) throw new Error("Close the quoted value before searching.");
  const words: string[] = [];
  const conditions: Condition[] = [];
  for (const { text } of scanned.items) {
    if (text.startsWith('"') || !text.includes(":")) words.push(unquote(text));
    else conditions.push(condition(text, fields));
  }
  return { text: words.join(" "), conditions };
}

/** Field names first, then values for the field being typed: enum values, else loaded rows'.
 * Each suggestion is the whole query with the token at the caret replaced, and the caret after it. */
export function suggestions(query: string, caret: number, fields: Field[], rows: readonly object[]): SearchSuggestion[] {
  const token = tokens(query).items.find((t) => caret >= t.start && caret <= t.end) ?? { start: caret, end: caret, text: "" };
  const prefix = query.slice(token.start, caret).replace(/^-/, "");
  const colon = prefix.indexOf(":");
  const replace = (text: string) => {
    const head = query.slice(0, token.start) + text;
    return { value: head + query.slice(token.end), caret: head.length };
  };
  if (colon === -1)
    return fields
      .filter((field) => field.key.startsWith(prefix.toLowerCase()))
      .map((field) => ({ ...replace(`${field.key}:`), label: `${field.key}:`, description: field.description }));
  const name = prefix.slice(0, colon).toLowerCase();
  const field = fields.find((candidate) => candidate.key === name);
  if (!field || field.kind === "number") return [];
  const typed = prefix.slice(colon + 1).replace(/^"/, "").toLowerCase();
  const values = new Set<string>(field.values ?? []);
  if (!field.values)
    for (const row of rows) {
      const value = (row as Record<string, unknown>)[field.column];
      if (typeof value === "string" && value.length <= 160) values.add(value);
    }
  return [...values]
    .filter((value) => value.toLowerCase().includes(typed))
    .slice(0, 12)
    .map((value) => ({ ...replace(`${name}:${quote(value)} `), label: value, description: field.description }));
}
