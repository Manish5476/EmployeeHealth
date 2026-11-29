/**
 * Zero-dependency pure TypeScript PKZIP archive builder.
 * Generates standard RFC 1950 / PKZIP 2.0 archives that unpack natively
 * in Windows File Explorer, macOS Archive Utility, iOS, Android, and Linux.
 */

// CRC-32 Lookup Table
const makeCrcTable = (): Uint32Array => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c;
  }
  return table;
};

const CRC_TABLE = makeCrcTable();

export const crc32 = (data: Uint8Array): number => {
  let crc = 0 ^ -1;
  for (let i = 0; i < data.length; i++) {
    crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ data[i]) & 0xff];
  }
  return (crc ^ -1) >>> 0;
};

export interface ZipFileEntry {
  name: string;
  data: Uint8Array;
}

export class SimpleZipBuilder {
  private entries: Array<{
    name: string;
    data: Uint8Array;
    crc: number;
    nameBytes: Uint8Array;
  }> = [];

  addFile(name: string, data: Uint8Array): void {
    const encoder = new TextEncoder();
    const nameBytes = encoder.encode(name);
    const checksum = crc32(data);
    this.entries.push({ name, data, crc: checksum, nameBytes });
  }

  buildUint8Array(): Uint8Array {
    const localHeaders: Uint8Array[] = [];
    const cdHeaders: Uint8Array[] = [];
    const offsets: number[] = [];

    let currentOffset = 0;

    for (const entry of this.entries) {
      offsets.push(currentOffset);

      // Local File Header (30 bytes + filename + data)
      const lfh = new Uint8Array(30);
      const lfhView = new DataView(lfh.buffer);
      lfhView.setUint32(0, 0x04034b50, true); // Local header signature
      lfhView.setUint16(4, 20, true); // Version needed to extract (2.0)
      lfhView.setUint16(6, 0x0800, true); // General purpose bit flag (Bit 11 = UTF-8)
      lfhView.setUint16(8, 0, true); // Compression method (0 = Store / Uncompressed for PNG)
      lfhView.setUint16(10, 0, true); // File last mod time
      lfhView.setUint16(12, 0, true); // File last mod date
      lfhView.setUint32(14, entry.crc, true); // CRC-32
      lfhView.setUint32(18, entry.data.length, true); // Compressed size
      lfhView.setUint32(22, entry.data.length, true); // Uncompressed size
      lfhView.setUint16(26, entry.nameBytes.length, true); // Filename length
      lfhView.setUint16(28, 0, true); // Extra field length

      localHeaders.push(lfh);
      currentOffset += lfh.length + entry.nameBytes.length + entry.data.length;
    }

    const cdStartOffset = currentOffset;

    // Central Directory Entries
    for (let i = 0; i < this.entries.length; i++) {
      const entry = this.entries[i];
      const localOffset = offsets[i];

      const cdh = new Uint8Array(46);
      const cdhView = new DataView(cdh.buffer);
      cdhView.setUint32(0, 0x02014b50, true); // Central directory file header signature
      cdhView.setUint16(4, 20, true); // Version made by
      cdhView.setUint16(6, 20, true); // Version needed to extract
      cdhView.setUint16(8, 0x0800, true); // Bit flags (UTF-8)
      cdhView.setUint16(10, 0, true); // Compression method (0 = Store)
      cdhView.setUint16(12, 0, true); // Last mod time
      cdhView.setUint16(14, 0, true); // Last mod date
      cdhView.setUint32(16, entry.crc, true); // CRC-32
      cdhView.setUint32(20, entry.data.length, true); // Compressed size
      cdhView.setUint32(24, entry.data.length, true); // Uncompressed size
      cdhView.setUint16(28, entry.nameBytes.length, true); // Filename length
      cdhView.setUint16(30, 0, true); // Extra field length
      cdhView.setUint16(32, 0, true); // File comment length
      cdhView.setUint16(34, 0, true); // Disk number start
      cdhView.setUint16(36, 0, true); // Internal file attributes
      cdhView.setUint32(38, 0, true); // External file attributes
      cdhView.setUint32(42, localOffset, true); // Relative offset of local header

      cdHeaders.push(cdh);
      currentOffset += cdh.length + entry.nameBytes.length;
    }

    const cdLength = currentOffset - cdStartOffset;

    // End of Central Directory Record (22 bytes)
    const eocd = new Uint8Array(22);
    const eocdView = new DataView(eocd.buffer);
    eocdView.setUint32(0, 0x06054b50, true); // EOCD signature
    eocdView.setUint16(4, 0, true); // Number of this disk
    eocdView.setUint16(6, 0, true); // Disk with central directory
    eocdView.setUint16(8, this.entries.length, true); // Total entries on this disk
    eocdView.setUint16(10, this.entries.length, true); // Total entries
    eocdView.setUint32(12, cdLength, true); // Central directory size
    eocdView.setUint32(16, cdStartOffset, true); // Central directory start offset
    eocdView.setUint16(20, 0, true); // Comment length

    // Calculate total buffer length and merge directly
    let totalLen = 0;
    for (let i = 0; i < this.entries.length; i++) {
      totalLen +=
        localHeaders[i].length + this.entries[i].nameBytes.length + this.entries[i].data.length;
    }
    for (let i = 0; i < this.entries.length; i++) {
      totalLen += cdHeaders[i].length + this.entries[i].nameBytes.length;
    }
    totalLen += eocd.length;

    const out = new Uint8Array(totalLen);
    let pos = 0;

    for (let i = 0; i < this.entries.length; i++) {
      out.set(localHeaders[i], pos);
      pos += localHeaders[i].length;
      out.set(this.entries[i].nameBytes, pos);
      pos += this.entries[i].nameBytes.length;
      out.set(this.entries[i].data, pos);
      pos += this.entries[i].data.length;
    }

    for (let i = 0; i < this.entries.length; i++) {
      out.set(cdHeaders[i], pos);
      pos += cdHeaders[i].length;
      out.set(this.entries[i].nameBytes, pos);
      pos += this.entries[i].nameBytes.length;
    }

    out.set(eocd, pos);
    return out;
  }

  buildBlob(): Blob {
    return new Blob([this.buildUint8Array()], { type: "application/zip" });
  }
}
