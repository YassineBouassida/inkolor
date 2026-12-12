// Panel sizes are small formulas ("L + 2*t", "(W + t) / 2", "min(H * 0.6, 40)") over the box's
// inner dimensions (docs/SUR-MESURE.md §3). A tiny parser, not eval(): numbers, names, + - * /,
// parentheses, unary minus, and min() / max().

export type Variables = Record<string, number>;

type Token =
  | { kind: "number"; value: number }
  | { kind: "name"; value: string }
  | { kind: "op"; value: string };

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  const pattern = /\s*(?:(\d+(?:\.\d+)?)|([A-Za-z_]\w*)|([-+*/(),]))/y;
  let index = 0;
  while (index < source.length) {
    if (/^\s*$/.test(source.slice(index))) break;
    pattern.lastIndex = index;
    const match = pattern.exec(source);
    if (!match) throw new Error(`Unexpected "${source.slice(index).trim()}" in "${source}"`);
    if (match[1] !== undefined) tokens.push({ kind: "number", value: Number(match[1]) });
    else if (match[2] !== undefined) tokens.push({ kind: "name", value: match[2] });
    else tokens.push({ kind: "op", value: match[3] });
    index = pattern.lastIndex;
  }
  return tokens;
}

const functions: Record<string, (...values: number[]) => number> = { min: Math.min, max: Math.max };

/** Evaluates a size formula. Unknown names or bad syntax throw: a model error, caught by tests. */
export function evaluate(source: string | number, variables: Variables): number {
  if (typeof source === "number") return source;
  const tokens = tokenize(source);
  let position = 0;
  const peek = () => tokens[position];
  const take = (value?: string) => {
    const token = tokens[position];
    if (!token || (value !== undefined && token.value !== value)) {
      throw new Error(`Expected "${value ?? "a value"}" in "${source}"`);
    }
    position++;
    return token;
  };

  // expression := term (("+" | "-") term)*  ;  term := factor (("*" | "/") factor)*
  function expression(): number {
    let value = term();
    while (peek()?.kind === "op" && (peek().value === "+" || peek().value === "-")) {
      value = take().value === "+" ? value + term() : value - term();
    }
    return value;
  }
  function term(): number {
    let value = factor();
    while (peek()?.kind === "op" && (peek().value === "*" || peek().value === "/")) {
      value = take().value === "*" ? value * factor() : value / factor();
    }
    return value;
  }
  function factor(): number {
    const token = take();
    if (token.kind === "number") return token.value;
    if (token.kind === "op" && token.value === "-") return -factor();
    if (token.kind === "op" && token.value === "(") {
      const value = expression();
      take(")");
      return value;
    }
    if (token.kind === "name") {
      const fn = functions[token.value];
      if (fn) {
        take("(");
        const args = [expression()];
        while (peek()?.value === ",") {
          take(",");
          args.push(expression());
        }
        take(")");
        return fn(...args);
      }
      if (!(token.value in variables))
        throw new Error(`Unknown name "${token.value}" in "${source}"`);
      return variables[token.value];
    }
    throw new Error(`Unexpected "${token.value}" in "${source}"`);
  }

  const value = expression();
  if (position < tokens.length)
    throw new Error(`Unexpected "${tokens[position].value}" in "${source}"`);
  if (!Number.isFinite(value)) throw new Error(`"${source}" is not a finite number`);
  return value;
}
