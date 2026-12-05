/**
 * The `Signature-Agent` header says where the agent's key directory lives.
 *
 * Two incompatible formats are in use, and this parser accepts both:
 * - string (what Cloudflare verifies today):  Signature-Agent: "https://agent.example"
 * - dictionary (later IETF drafts):           Signature-Agent: sig1="https://agent.example"
 *
 * With the dictionary form the member key is the signature label, so each
 * signature can point to its own directory.
 */
export type SignatureAgent =
  | { format: 'string'; url: string }
  | { format: 'dictionary'; byLabel: ReadonlyMap<string, string> };

const QUOTED = /^"((?:[^"\\]|\\.)*)"/;

function unquote(input: string): { value: string; rest: string } | undefined {
  const match = QUOTED.exec(input);
  if (!match || match[1] === undefined) return undefined;
  return { value: match[1].replace(/\\(.)/g, '$1'), rest: input.slice(match[0].length) };
}

/** Split a structured-field list/dictionary on commas that are outside quotes. */
function splitMembers(input: string): string[] {
  const members: string[] = [];
  let current = '';
  let quoted = false;
  for (let i = 0; i < input.length; i++) {
    const char = input[i] as string;
    if (char === '\\' && quoted) {
      current += char + (input[++i] ?? '');
    } else if (char === '"') {
      quoted = !quoted;
      current += char;
    } else if (char === ',' && !quoted) {
      members.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  if (quoted) throw new SyntaxError('Unterminated string in Signature-Agent');
  members.push(current.trim());
  return members.filter(Boolean);
}

/** Parse a `Signature-Agent` header value. Throws `SyntaxError` when malformed. */
export function parseSignatureAgent(header: string): SignatureAgent {
  const value = header.trim();
  if (value.startsWith('"')) {
    const parsed = unquote(value);
    // Parameters after the string (`;type=directory`) are allowed and ignored.
    if (!parsed || (parsed.rest && !parsed.rest.trimStart().startsWith(';'))) {
      throw new SyntaxError('Malformed Signature-Agent string');
    }
    return { format: 'string', url: parsed.value };
  }

  const byLabel = new Map<string, string>();
  for (const member of splitMembers(value)) {
    const eq = member.indexOf('=');
    const label = eq === -1 ? '' : member.slice(0, eq);
    const parsed = eq === -1 ? undefined : unquote(member.slice(eq + 1));
    if (!/^[a-z*][a-z0-9_.*-]*$/.test(label) || !parsed) {
      throw new SyntaxError('Malformed Signature-Agent dictionary');
    }
    byLabel.set(label, parsed.value);
  }
  if (byLabel.size === 0) throw new SyntaxError('Empty Signature-Agent');
  return { format: 'dictionary', byLabel };
}
