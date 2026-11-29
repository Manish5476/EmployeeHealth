import { describe, it, expect } from "vitest";
import { SimpleZipBuilder, crc32 } from "@/lib/zip-builder";

describe("SimpleZipBuilder", () => {
  it("computes accurate CRC-32 checksums", () => {
    const encoder = new TextEncoder();
    const data = encoder.encode("123456789");
    // Standard CRC-32 for "123456789" is 0xCBF43926 (3421780262)
    expect(crc32(data)).toBe(0xcbf43926);
  });

  it("builds a valid zip blob containing multiple files", async () => {
    const builder = new SimpleZipBuilder();
    const encoder = new TextEncoder();

    builder.addFile("employee_1_front.png", encoder.encode("mock_png_data_front"));
    builder.addFile("employee_1_back.png", encoder.encode("mock_png_data_back"));

    const bytes = builder.buildUint8Array();
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(bytes.length).toBeGreaterThan(100);

    // Verify binary signature PK\x03\x04
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    expect(view.getUint32(0, true)).toBe(0x04034b50);

    const blob = builder.buildBlob();
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toBe("application/zip");
  });
});
