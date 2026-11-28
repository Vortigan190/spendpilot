import { ImageResponse } from "next/og";

// Link preview (1200×630): the landing's headline next to the sample statement.
// One static image, so it uses the default language (Italian) and euro.
export const alt = "SpendPilot: le spese dell'azienda, tenute con il rigore di un bilancio. Prospetto di esempio, 3.072,00 € al mese";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const NAVY = "#0b1f3a";
const RULE = "#d5d9df";
const GREY = "#4a5565";

const LINES: [string, string, string, boolean][] = [
  ["AWS", "4 giorni", "340,00 €", true],
  ["Datadog", "7 giorni", "186,00 €", false],
  ["Adobe Creative Cloud", "61 giorni", "89,99 €", false],
  ["ChatGPT", "2 giorni", "60,00 €", true],
  ["Altri 32 abbonamenti", "", "2.396,01 €", false],
];

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#fff8ef", fontFamily: "sans-serif", color: NAVY }}>
        <div style={{ display: "flex", justifyContent: "space-between", padding: "14px 64px", background: NAVY, color: "#c9d1dc", fontSize: 17, letterSpacing: 3 }}>
          <span>CONTROLLO DELLE SPESE AZIENDALI</span>
          <span>NESSUN ACCESSO AL CONTO BANCARIO</span>
        </div>
        <div style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "space-between", padding: "0 64px", gap: 48 }}>
          <div style={{ display: "flex", flexDirection: "column", maxWidth: 540 }}>
            <div style={{ display: "flex", fontFamily: "serif", fontSize: 34, fontWeight: 700 }}>SpendPilot</div>
            <div style={{ display: "flex", marginTop: 30, fontFamily: "serif", fontSize: 60, lineHeight: 1.08, letterSpacing: -1 }}>
              Le spese dell'azienda, tenute con il rigore di un bilancio.
            </div>
            <div style={{ display: "flex", marginTop: 26, fontSize: 24, color: "#33415a" }}>Per aziende da 5 a 50 persone · da 9 € al mese</div>
          </div>

          <div style={{ width: 470, display: "flex", flexDirection: "column", background: "#ffffff", border: `3px solid ${NAVY}`, boxShadow: "10px 10px 0 #ff5a1f" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", padding: "18px 22px", borderBottom: `3px solid ${NAVY}` }}>
              <span style={{ fontFamily: "serif", fontSize: 25 }}>Prospetto abbonamenti</span>
              <span style={{ fontSize: 14, letterSpacing: 2, color: GREY }}>NOVEMBRE</span>
            </div>
            {LINES.map(([name, days, amount, soon]) => (
              <div key={name} style={{ display: "flex", justifyContent: "space-between", padding: "13px 22px", borderBottom: `1px solid ${RULE}`, fontSize: 20 }}>
                <span style={{ display: "flex", width: 210 }}>{name}</span>
                <span style={{ display: "flex", width: 90, fontFamily: "monospace", color: soon ? "#9b1c1c" : NAVY }}>{days}</span>
                <span style={{ display: "flex", fontFamily: "monospace" }}>{amount}</span>
              </div>
            ))}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", padding: "16px 22px" }}>
              <span style={{ fontSize: 20, fontWeight: 700 }}>Totale attivo</span>
              <span style={{ fontFamily: "monospace", fontSize: 26 }}>3.072,00 €</span>
            </div>
          </div>
        </div>
      </div>
    ),
    size,
  );
}
