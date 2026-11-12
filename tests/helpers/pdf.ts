import { inflateSync } from "node:zlib";

/** Reads the text back out of a pdf-lib document: inflate each stream, then decode `<hex> Tj` operators. */
export function extractPdfText(bytes: Uint8Array): string {
  const buf = Buffer.from(bytes);
  const raw = buf.toString("latin1");
  const decoder = new TextDecoder("windows-1252");
  let out = "";
  const re = /stream\r?\n/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw))) {
    const start = m.index + m[0].length;
    const end = raw.indexOf("endstream", start);
    if (end < 0) break;
    try {
      const inflated = inflateSync(buf.subarray(start, end)).toString("latin1");
      for (const t of inflated.matchAll(/<([0-9A-Fa-f]+)>\s*Tj/g)) out += `${decoder.decode(Buffer.from(t[1], "hex"))}\n`;
    } catch {
      /* not a text stream */
    }
    re.lastIndex = end + "endstream".length; // skip past the marker, which itself ends in "stream"
  }
  return out;
}
