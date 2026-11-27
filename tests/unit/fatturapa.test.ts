import { describe, expect, it } from "vitest";
import { EInvoiceError, extractXml, parseFatturaPA, paymentMethodOf } from "@/server/einvoice/fatturapa";

// A typical passive invoice as it comes from the SdI (trimmed, structure as in the spec).
const XML = `<?xml version="1.0" encoding="UTF-8"?>
<p:FatturaElettronica versione="FPR12" xmlns:ds="http://www.w3.org/2000/09/xmldsig#" xmlns:p="http://ivaservizi.agenziaentrate.gov.it/docs/xsd/fatture/v1.2">
  <FatturaElettronicaHeader>
    <DatiTrasmissione><IdTrasmittente><IdPaese>IT</IdPaese><IdCodice>01234567890</IdCodice></IdTrasmittente><ProgressivoInvio>00001</ProgressivoInvio><FormatoTrasmissione>FPR12</FormatoTrasmissione><CodiceDestinatario>0000000</CodiceDestinatario></DatiTrasmissione>
    <CedentePrestatore>
      <DatiAnagrafici>
        <IdFiscaleIVA><IdPaese>IT</IdPaese><IdCodice>12345678903</IdCodice></IdFiscaleIVA>
        <CodiceFiscale>12345678903</CodiceFiscale>
        <Anagrafica><Denominazione>Studio Rossi &amp; Figli S.r.l.</Denominazione></Anagrafica>
        <RegimeFiscale>RF01</RegimeFiscale>
      </DatiAnagrafici>
    </CedentePrestatore>
    <CessionarioCommittente>
      <DatiAnagrafici><IdFiscaleIVA><IdPaese>IT</IdPaese><IdCodice>09876543210</IdCodice></IdFiscaleIVA><Anagrafica><Denominazione>Came spa</Denominazione></Anagrafica></DatiAnagrafici>
    </CessionarioCommittente>
  </FatturaElettronicaHeader>
  <FatturaElettronicaBody>
    <DatiGenerali>
      <DatiGeneraliDocumento>
        <TipoDocumento>TD01</TipoDocumento><Divisa>EUR</Divisa><Data>2026-11-03</Data><Numero>FPR 214/26</Numero>
        <ImportoTotaleDocumento>1220.00</ImportoTotaleDocumento>
      </DatiGeneraliDocumento>
    </DatiGenerali>
    <DatiBeniServizi>
      <DettaglioLinee><NumeroLinea>1</NumeroLinea><Descrizione>Consulenza fiscale novembre — attività</Descrizione><PrezzoUnitario>1000.00</PrezzoUnitario><PrezzoTotale>1000.00</PrezzoTotale><AliquotaIVA>22.00</AliquotaIVA></DettaglioLinee>
      <DatiRiepilogo><AliquotaIVA>22.00</AliquotaIVA><ImponibileImporto>1000.00</ImponibileImporto><Imposta>220.00</Imposta></DatiRiepilogo>
    </DatiBeniServizi>
    <DatiPagamento>
      <CondizioniPagamento>TP02</CondizioniPagamento>
      <DettaglioPagamento><ModalitaPagamento>MP05</ModalitaPagamento><DataScadenzaPagamento>2026-12-03</DataScadenzaPagamento><ImportoPagamento>1220.00</ImportoPagamento></DettaglioPagamento>
    </DatiPagamento>
  </FatturaElettronicaBody>
</p:FatturaElettronica>`;

const utf8 = (s: string) => new TextEncoder().encode(s);

/** A fake signed file: binary junk around the XML, cut into 1000-byte DER chunks like real .p7m files. */
function fakeP7m(xml: string): Uint8Array {
  const body = utf8(xml);
  const parts: number[] = [0x30, 0x80, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x07, 0x02, 0xa0, 0x80];
  for (let i = 0; i < body.length; i += 1000) {
    const chunk = body.subarray(i, i + 1000);
    parts.push(0x04, 0x82, chunk.length >> 8, chunk.length & 0xff, ...chunk);
  }
  parts.push(0x00, 0x00, 0x31, 0x82, 0x01, 0x00, 0xde, 0xad, 0xbe, 0xef);
  return Uint8Array.from(parts);
}

describe("reading an Italian e-invoice", () => {
  it("reads supplier, number, date, totals, VAT, due date and payment", () => {
    const doc = parseFatturaPA(extractXml(utf8(XML)));
    expect(doc).toMatchObject({
      documentType: "TD01",
      kind: "invoice",
      supplier: { name: "Studio Rossi & Figli S.r.l.", vatNumber: "IT12345678903", taxCode: "12345678903" },
      number: "FPR 214/26",
      date: "2026-11-03",
      currency: "EUR",
      total: 1220,
      vat: 220,
      dueDate: "2026-12-03",
      paymentCode: "MP05",
      description: "Consulenza fiscale novembre — attività",
      lines: 1,
      documents: 1,
    });
    expect(paymentMethodOf(doc.paymentCode)).toBe("BANK_TRANSFER");
  });

  it("reads the same invoice out of a signed .p7m, chunk headers and all", () => {
    const long = XML.replace("Consulenza fiscale", "Consulenza fiscale " + "x".repeat(2500));
    const doc = parseFatturaPA(extractXml(fakeP7m(long)));
    expect(doc.number).toBe("FPR 214/26");
    expect(doc.total).toBe(1220);
    expect(doc.description).toContain("— attività");
  });

  it("reads a base64 .p7m too", () => {
    const p7m = fakeP7m(XML);
    let bin = "";
    for (const b of p7m) bin += String.fromCharCode(b);
    expect(parseFatturaPA(extractXml(utf8(btoa(bin)))).supplier.vatNumber).toBe("IT12345678903");
  });

  it("adds up the summaries when there is no declared total, and spots credit notes", () => {
    const noTotal = XML.replace(/<ImportoTotaleDocumento>[^<]*<\/ImportoTotaleDocumento>/, "").replace("TD01", "TD04");
    const doc = parseFatturaPA(noTotal);
    expect(doc.total).toBe(1220);
    expect(doc.kind).toBe("creditNote");
  });

  it("names a sole trader by first and last name", () => {
    const person = XML.replace("<Denominazione>Studio Rossi &amp; Figli S.r.l.</Denominazione>", "<Nome>Mario</Nome><Cognome>Bianchi</Cognome>");
    expect(parseFatturaPA(person).supplier.name).toBe("Mario Bianchi");
  });

  it("refuses files that aren't FatturaPA", () => {
    expect(() => extractXml(utf8("%PDF-1.7 not an xml"))).toThrow(EInvoiceError);
    expect(() => parseFatturaPA("<invoice><total>1</total></invoice>")).toThrow(EInvoiceError);
  });
});
