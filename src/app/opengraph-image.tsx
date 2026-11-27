import { ImageResponse } from "next/og";

// Link preview (1200×630): the landing's receipt, so a shared link shows the idea at a glance.
// One static image, so it uses the default language (Italian) and euro.
export const alt = "SpendPilot: lo scontrino degli abbonamenti software di un team, 4847 € al mese";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const LINES: [string, string, string?][] = [
  ["HubSpot", "450,00"],
  ["AWS", "340,00"],
  ["GitHub", "252,00"],
  ["Slack", "125,00"],
  ["Microsoft Teams", "60,00", "fa lo stesso di Slack"],
  ["Confluence", "57,50", "fa lo stesso di Notion"],
  ["LastPass", "4,00", "nessuno ne è responsabile"],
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
          padding: "0 80px",
          background: "linear-gradient(135deg, #f5f6f8 0%, #e6eaf7 100%)",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", maxWidth: 560 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 30, fontWeight: 700, color: "#0f1a2e" }}>
            <div style={{ width: 44, height: 44, borderRadius: 11, background: "#3046b4", display: "flex" }} />
            SpendPilot
          </div>
          <div style={{ marginTop: 40, fontSize: 68, lineHeight: 1.05, fontWeight: 700, color: "#0f1a2e", letterSpacing: -2 }}>
            Scopri quanto spendi davvero in software
          </div>
          <div style={{ marginTop: 28, fontSize: 28, color: "#5a6478" }}>Per team da 5 a 50 · 19 € al mese, fisso</div>
        </div>

        <div
          style={{
            width: 420,
            display: "flex",
            flexDirection: "column",
            background: "#ffffff",
            padding: "32px 34px",
            transform: "rotate(-2deg)",
            boxShadow: "0 30px 60px -20px rgba(17,24,39,0.35)",
            fontFamily: "monospace",
            color: "#0f1a2e",
          }}
        >
          <div style={{ display: "flex", justifyContent: "center", fontSize: 18, letterSpacing: 4, fontWeight: 700 }}>
            ANALISI SPENDPILOT
          </div>
          <div style={{ marginTop: 18, borderTop: "2px dashed #cfd4de", display: "flex" }} />
          {LINES.map(([name, amount, flag]) => (
            <div key={name} style={{ display: "flex", flexDirection: "column", marginTop: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 20 }}>
                <span>{name}</span>
                <span>{amount}</span>
              </div>
              {flag && <div style={{ display: "flex", fontSize: 15, color: "#c93a2e", paddingLeft: 14 }}>↳ {flag}</div>}
            </div>
          ))}
          <div style={{ marginTop: 18, borderTop: "3px solid #0f1a2e", display: "flex" }} />
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginTop: 12 }}>
            <span style={{ fontSize: 16, letterSpacing: 2, whiteSpace: "nowrap" }}>TOTALE / MESE</span>
            <span style={{ fontSize: 44, fontWeight: 700, color: "#3046b4" }}>4847,00 €</span>
          </div>
        </div>
      </div>
    ),
    size,
  );
}
