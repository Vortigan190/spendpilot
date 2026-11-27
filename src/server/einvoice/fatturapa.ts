// Italian e-invoices (FatturaPA, the XML every invoice goes through on the
// SdI). The data is structured, so it is read exactly: no OCR, no model. Works
// on the plain .xml and on the signed .xml.p7m (the XML sits inside the
// signature envelope). Pure: bytes in, fields out.

export class EInvoiceError extends Error {
  constructor(public code: "notFatturaPA" | "unreadable" | "tooBig") {
    super(code);
  }
}

export interface EInvoice {
  /** TD01 invoice, TD04 credit note, …; see `kind`. */
  documentType: string;
  kind: "invoice" | "creditNote" | "other";
  supplier: { name: string | null; vatNumber: string | null; taxCode: string | null };
  number: string | null;
  /** YYYY-MM-DD */
  date: string | null;
  currency: string;
  /** VAT included. */
  total: number | null;
  vat: number | null;
  dueDate: string | null;
  /** The SdI payment code (MP05 bank transfer, MP08 card…). */
  paymentCode: string | null;
  description: string | null;
  lines: number;
  /** More than one document in the file (a batch): only the first is read. */
  documents: number;
}

export const MAX_EINVOICE_BYTES = 5 * 1024 * 1024;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const decodeEntities = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e: string) =>
    e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENTITIES[e.toLowerCase()],
  );

/** Every element with this local name, whatever its namespace prefix. */
function blocks(xml: string, name: string): string[] {
  const re = new RegExp(`<(?:[\\w.-]+:)?${name}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w.-]+:)?${name}\\s*>`, "g");
  return [...xml.matchAll(re)].map((m) => m[1]);
}
const first = (xml: string | undefined, name: string): string | null => {
  if (!xml) return null;
  const b = blocks(xml, name)[0];
  if (b === undefined) return null;
  const text = decodeEntities(b.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")).replace(/\s+/g, " ").trim();
  return text || null;
};
const num = (s: string | null) => {
  if (s === null) return null;
  const n = Number(s.replace(",", "."));
  return Number.isFinite(n) ? n : null;
};
const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * The XML text out of the uploaded bytes: plain XML, a base64 .p7m, or a
 * binary (DER) .p7m, where long content is split into chunks whose small
 * headers (0x04 0x81 n / 0x04 0x82 n n) interrupt the text and are removed.
 */
export function extractXml(bytes: Uint8Array): string {
  if (bytes.length > MAX_EINVOICE_BYTES) throw new EInvoiceError("tooBig");
  // One character per byte, exactly (TextDecoder's "latin1" is really windows-1252 and remaps 0x80-0x9F).
  let latin = binary(bytes);
  if (!latin.includes("<") && /^[A-Za-z0-9+/=\s]+$/.test(latin.trim())) {
    try {
      latin = atob(latin.replace(/\s+/g, ""));
    } catch {
      throw new EInvoiceError("unreadable");
    }
  }
  const start = latin.search(/<\?xml|<(?:[\w.-]+:)?FatturaElettronica[\s>]/);
  if (start < 0) throw new EInvoiceError("notFatturaPA");
  // Chunk headers out first: one may fall inside the closing tag. XML text never holds a 0x04 byte.
  const tail = latin.slice(start).replace(/\x04\x82[\s\S]{2}|\x04\x81[\s\S]/g, "");
  let end = -1;
  for (const m of tail.matchAll(/<\/(?:[\w.-]+:)?FatturaElettronica\s*>/g)) end = m.index + m[0].length;
  if (end < 0) throw new EInvoiceError("notFatturaPA");
  const cleaned = tail.slice(0, end);
  // Back to bytes, then read as the encoding the XML declares (UTF-8 unless it says otherwise).
  const raw = Uint8Array.from(cleaned, (c) => c.charCodeAt(0));
  const declared = /encoding=["']([\w-]+)["']/i.exec(cleaned.slice(0, 200))?.[1]?.toLowerCase();
  const encoding = declared && declared !== "utf-8" && declared !== "utf8" ? "windows-1252" : "utf-8";
  return new TextDecoder(encoding).decode(raw);
}

function binary(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 8192) out += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return out;
}

export function parseFatturaPA(xml: string): EInvoice {
  if (!/<(?:[\w.-]+:)?FatturaElettronica[\s>]/.test(xml)) throw new EInvoiceError("notFatturaPA");
  const header = blocks(xml, "FatturaElettronicaHeader")[0];
  const bodies = blocks(xml, "FatturaElettronicaBody");
  if (!header || !bodies.length) throw new EInvoiceError("notFatturaPA");
  const body = bodies[0];

  const seller = blocks(header, "CedentePrestatore")[0];
  const vatBlock = seller ? blocks(seller, "IdFiscaleIVA")[0] : undefined;
  const country = first(vatBlock, "IdPaese");
  const code = first(vatBlock, "IdCodice");
  const company = first(seller, "Denominazione");
  const person = [first(seller, "Nome"), first(seller, "Cognome")].filter(Boolean).join(" ");

  const general = blocks(body, "DatiGeneraliDocumento")[0];
  const documentType = first(general, "TipoDocumento") ?? "";
  const summaries = blocks(body, "DatiRiepilogo");
  const net = summaries.reduce((sum, s) => sum + (num(first(s, "ImponibileImporto")) ?? 0), 0);
  const vat = summaries.reduce((sum, s) => sum + (num(first(s, "Imposta")) ?? 0), 0);
  const declaredTotal = num(first(general, "ImportoTotaleDocumento"));
  const payment = blocks(body, "DettaglioPagamento")[0];
  const lines = blocks(body, "DettaglioLinee");

  return {
    documentType,
    kind: documentType === "TD04" || documentType === "TD08" ? "creditNote" : /^TD0[1-3]$|^TD06$|^TD2[4-7]$/.test(documentType) ? "invoice" : "other",
    supplier: {
      name: company ?? (person || null),
      vatNumber: country && code ? `${country}${code}`.toUpperCase() : null,
      taxCode: first(seller, "CodiceFiscale"),
    },
    number: first(general, "Numero"),
    date: first(general, "Data")?.slice(0, 10) ?? null,
    currency: (first(general, "Divisa") ?? "EUR").toUpperCase(),
    total: declaredTotal ?? (summaries.length ? round2(net + vat) : num(first(payment, "ImportoPagamento"))),
    vat: summaries.length ? round2(vat) : null,
    dueDate: first(payment, "DataScadenzaPagamento")?.slice(0, 10) ?? null,
    paymentCode: first(payment, "ModalitaPagamento"),
    description: first(lines[0], "Descrizione") ?? first(general, "Causale"),
    lines: lines.length,
    documents: bodies.length,
  };
}

/** SdI payment codes to the app's payment methods. */
export function paymentMethodOf(code: string | null): "BANK_TRANSFER" | "CREDIT_CARD" | "DEBIT_CARD" | "CASH" | "CHECK" | "OTHER" | null {
  switch (code) {
    case null:
      return null;
    case "MP01":
      return "CASH";
    case "MP02":
    case "MP03":
      return "CHECK";
    case "MP05":
    case "MP19":
    case "MP20":
    case "MP21":
      return "BANK_TRANSFER";
    case "MP08":
      return "CREDIT_CARD";
    default:
      return "OTHER";
  }
}
