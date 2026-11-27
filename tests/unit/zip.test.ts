import { describe, expect, it } from "vitest";
import { crc32, zip } from "@/server/lib/zip";

const enc = new TextEncoder();
const u32 = (b: Uint8Array, at: number) => new DataView(b.buffer, b.byteOffset).getUint32(at, true);
const u16 = (b: Uint8Array, at: number) => new DataView(b.buffer, b.byteOffset).getUint16(at, true);

describe("the ZIP writer", () => {
  it("computes the standard CRC-32", () => {
    expect(crc32(enc.encode("123456789"))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array())).toBe(0);
  });

  it("writes stored entries, a central directory and its end record", () => {
    const a = enc.encode("ciao");
    const b = enc.encode("Data;Importo\r\n2026-10-01;12,50");
    const out = zip([
      { name: "LEGGIMI.txt", data: a },
      { name: "fatture/2026-10-01_fattura è.pdf", data: b },
    ]);
    expect(u32(out, 0)).toBe(0x04034b50);
    const end = out.length - 22;
    expect(u32(out, end)).toBe(0x06054b50);
    expect(u16(out, end + 10)).toBe(2);
    const centralAt = u32(out, end + 16);
    expect(u32(out, centralAt)).toBe(0x02014b50);
    // First entry: name and data right after its 30-byte header, CRC and sizes in the header.
    expect(new TextDecoder().decode(out.slice(30, 30 + 11))).toBe("LEGGIMI.txt");
    expect(u32(out, 14)).toBe(crc32(a));
    expect(u32(out, 18)).toBe(a.length);
    expect(new TextDecoder().decode(out.slice(41, 45))).toBe("ciao");
    // UTF-8 name flag set, so "è" survives.
    expect(u16(out, 6) & 0x0800).toBe(0x0800);
  });
});
