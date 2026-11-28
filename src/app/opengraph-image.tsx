import { ImageResponse } from "next/og";

// Link preview (1200×630): the landing's headline and receipt, so a shared link shows the idea at a glance.
// One static image, so it uses the default language (Italian) and euro.
export const alt = "SpendPilot: smetti di pagare cose che non usi. Lo scontrino degli abbonamenti di un'azienda, 3072 € al mese";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const INK = "#14091f";

const LINES: [string, string, string?][] = [
  ["AWS", "340,00"],
  ["DATADOG", "186,00"],
  ["ADOBE CREATIVE CLOUD", "89,99"],
  ["CHATGPT", "60,00", "RINNOVO TRA 2 GIORNI"],
  ["CONFLUENCE", "57,50"],
  ["BUFFER", "18,00", "NESSUN RESPONSABILE"],
];

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 70px",
          background: "linear-gradient(120deg, #ffd23f 0%, #ff8a00 38%, #ff5a1f 68%, #ff4d9d 100%)",
          fontFamily: "sans-serif",
          color: INK,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", maxWidth: 620 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 34, fontWeight: 800, letterSpacing: -1 }}>
            <div style={{ width: 44, height: 44, borderRadius: 12, background: "#ff5a1f", border: `4px solid ${INK}`, display: "flex" }} />
            SPENDPILOT
          </div>
          <div style={{ display: "flex", flexDirection: "column", marginTop: 34, fontSize: 92, lineHeight: 0.95, fontWeight: 800, letterSpacing: -4 }}>
            <span>SMETTI DI PAGARE</span>
            <span style={{ color: "#ffffff", textShadow: `5px 5px 0 ${INK}` }}>COSE CHE NON USI.</span>
          </div>
          <div
            style={{
              display: "flex",
              alignSelf: "flex-start",
              marginTop: 34,
              padding: "12px 22px",
              fontSize: 26,
              fontWeight: 600,
              background: "#ffffff",
              border: `4px solid ${INK}`,
              borderRadius: 999,
            }}
          >
            Per aziende da 5 a 50 persone · da 9 € al mese
          </div>
        </div>

        <div
          style={{
            width: 400,
            display: "flex",
            flexDirection: "column",
            background: "#ffffff",
            padding: "30px 30px 34px",
            transform: "rotate(3deg)",
            border: `4px solid ${INK}`,
            boxShadow: `14px 14px 0 ${INK}`,
            fontFamily: "monospace",
          }}
        >
          <div style={{ display: "flex", justifyContent: "center", fontSize: 21, fontWeight: 700 }}>*** SPENDPILOT ***</div>
          <div style={{ marginTop: 16, borderTop: `3px dashed ${INK}`, display: "flex" }} />
          {LINES.map(([name, amount, flag]) => (
            <div key={name} style={{ display: "flex", flexDirection: "column", marginTop: 9 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 19 }}>
                <span>{name}</span>
                <span>{amount}</span>
              </div>
              {flag && (
                <div style={{ display: "flex", marginTop: 5, fontSize: 17, fontWeight: 700, background: flag.startsWith("RINNOVO") ? "#ffd23f" : "#ff9ec6", padding: "2px 8px" }}>
                  &gt; {flag}
                </div>
              )}
            </div>
          ))}
          <div style={{ marginTop: 16, borderTop: `3px dashed ${INK}`, display: "flex" }} />
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginTop: 12, fontWeight: 700 }}>
            <span style={{ fontSize: 22, whiteSpace: "nowrap" }}>TOTALE MESE</span>
            <span style={{ fontSize: 34 }}>3072 €</span>
          </div>
        </div>
      </div>
    ),
    size,
  );
}
