/**
 * Zero-dependency browser-native Excel (.xlsx) & CSV/TSV parser
 * Maps flexible spreadsheet column headers to the `employees` schema.
 */

export interface ParsedEmployeeImportRow {
  full_name: string;
  email: string;
  employee_id: string;
  department: string;
  designation: string;
  phone: string | null;
  location: string | null;
}

const HEADER_ALIASES: Record<keyof ParsedEmployeeImportRow, string[]> = {
  full_name: ["full_name", "fullname", "name", "employeename", "membername", "staffname"],
  email: ["email", "emailaddress", "officialemail", "mail", "emailid"],
  employee_id: ["employee_id", "employeeid", "empid", "empcode", "code", "id", "staffid"],
  department: ["department", "dept", "division", "team"],
  designation: ["designation", "role", "title", "jobtitle", "position"],
  phone: ["phone", "phonenumber", "mobile", "contact", "contactnumber", "telephone"],
  location: ["location", "city", "office", "branch", "site"],
};

function normalizeHeader(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function mapHeadersToSchema(
  headers: string[],
): Partial<Record<keyof ParsedEmployeeImportRow, number>> {
  const mapping: Partial<Record<keyof ParsedEmployeeImportRow, number>> = {};
  headers.forEach((h, idx) => {
    const norm = normalizeHeader(h);
    if (!norm) return;
    for (const [field, aliases] of Object.entries(HEADER_ALIASES) as Array<
      [keyof ParsedEmployeeImportRow, string[]]
    >) {
      if (mapping[field] === undefined && aliases.some((a) => normalizeHeader(a) === norm)) {
        mapping[field] = idx;
      }
    }
  });
  return mapping;
}

function colRefToIndex(ref: string): number {
  const letters = ref.replace(/[0-9]/g, "").toUpperCase();
  let col = 0;
  for (let i = 0; i < letters.length; i++) {
    col = col * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, col - 1);
}

/**
 * Parse a delimited text string (CSV or TSV) into a 2D array of strings.
 */
export function parseDelimitedRows(text: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = "";
  let inQuotes = false;

  // Auto-detect tab vs comma from first line
  const firstLine = text.split(/\r?\n/)[0] || "";
  const delimiter =
    (firstLine.match(/\t/g)?.length || 0) > (firstLine.match(/,/g)?.length || 0) ? "\t" : ",";

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentCell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentCell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentCell.trim());
      currentCell = "";
    } else if (ch === "\r" && next === "\n") {
      currentRow.push(currentCell.trim());
      if (currentRow.some((c) => c.length > 0)) rows.push(currentRow);
      currentRow = [];
      currentCell = "";
      i++;
    } else if (ch === "\n" || ch === "\r") {
      currentRow.push(currentCell.trim());
      if (currentRow.some((c) => c.length > 0)) rows.push(currentRow);
      currentRow = [];
      currentCell = "";
    } else {
      currentCell += ch;
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell.trim());
    if (currentRow.some((c) => c.length > 0)) rows.push(currentRow);
  }

  return rows;
}

async function inflateRaw(compressed: Uint8Array): Promise<Uint8Array> {
  const ds = new DecompressionStream("deflate-raw");
  const writer = ds.writable.getWriter();
  await writer.write(new Uint8Array(compressed));
  await writer.close();
  const out = await new Response(ds.readable).arrayBuffer();
  return new Uint8Array(out);
}

/**
 * Extract named entries from a PKZIP buffer using Central Directory records.
 */
async function extractZipEntries(buffer: ArrayBuffer): Promise<Map<string, string>> {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const decoder = new TextDecoder("utf-8");
  const files = new Map<string, string>();

  // Locate End of Central Directory (PK\x05\x06)
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65558); i--) {
    if (
      bytes[i] === 0x50 &&
      bytes[i + 1] === 0x4b &&
      bytes[i + 2] === 0x05 &&
      bytes[i + 3] === 0x06
    ) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error("Invalid .xlsx file: ZIP directory not found.");
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  let cdOffset = view.getUint32(eocdOffset + 16, true);

  for (let idx = 0; idx < totalEntries; idx++) {
    if (
      bytes[cdOffset] !== 0x50 ||
      bytes[cdOffset + 1] !== 0x4b ||
      bytes[cdOffset + 2] !== 0x01 ||
      bytes[cdOffset + 3] !== 0x02
    ) {
      break;
    }

    const method = view.getUint16(cdOffset + 10, true);
    const compressedSize = view.getUint32(cdOffset + 20, true);
    const fileNameLen = view.getUint16(cdOffset + 28, true);
    const extraLen = view.getUint16(cdOffset + 30, true);
    const commentLen = view.getUint16(cdOffset + 32, true);
    const localHeaderOffset = view.getUint32(cdOffset + 42, true);

    const fileName = decoder.decode(bytes.subarray(cdOffset + 46, cdOffset + 46 + fileNameLen));
    cdOffset += 46 + fileNameLen + extraLen + commentLen;

    if (!fileName.endsWith(".xml")) continue;

    const lfhFileNameLen = view.getUint16(localHeaderOffset + 26, true);
    const lfhExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + lfhFileNameLen + lfhExtraLen;
    const rawSlice = bytes.subarray(dataStart, dataStart + compressedSize);

    if (method === 0) {
      files.set(fileName, decoder.decode(rawSlice));
    } else if (method === 8) {
      const inflated = await inflateRaw(rawSlice);
      files.set(fileName, decoder.decode(inflated));
    }
  }

  return files;
}

/**
 * Parse an .xlsx ArrayBuffer into a 2D array of cell strings.
 */
export async function parseXlsxRows(buffer: ArrayBuffer): Promise<string[][]> {
  const entries = await extractZipEntries(buffer);
  const parser = new DOMParser();

  // 1. Parse sharedStrings.xml if present
  const sharedStrings: string[] = [];
  const ssXml = entries.get("xl/sharedStrings.xml");
  if (ssXml) {
    const ssDoc = parser.parseFromString(ssXml, "application/xml");
    const siNodes = ssDoc.getElementsByTagName("si");
    for (let i = 0; i < siNodes.length; i++) {
      const tNodes = siNodes[i].getElementsByTagName("t");
      let combined = "";
      for (let j = 0; j < tNodes.length; j++) {
        combined += tNodes[j].textContent || "";
      }
      sharedStrings.push(combined);
    }
  }

  // 2. Find first worksheet XML
  const sheetKey =
    entries.has("xl/worksheets/sheet1.xml")
      ? "xl/worksheets/sheet1.xml"
      : Array.from(entries.keys()).find((k) => k.startsWith("xl/worksheets/sheet"));

  if (!sheetKey) {
    throw new Error("No worksheet found inside the Excel (.xlsx) file.");
  }

  const sheetDoc = parser.parseFromString(entries.get(sheetKey)!, "application/xml");
  const rowNodes = sheetDoc.getElementsByTagName("row");
  const grid: string[][] = [];

  for (let r = 0; r < rowNodes.length; r++) {
    const cells = rowNodes[r].getElementsByTagName("c");
    const rowArr: string[] = [];

    for (let c = 0; c < cells.length; c++) {
      const cell = cells[c];
      const ref = cell.getAttribute("r") || "";
      const colIdx = ref ? colRefToIndex(ref) : c;
      const cellType = cell.getAttribute("t");

      let val = "";
      if (cellType === "inlineStr") {
        const tNodes = cell.getElementsByTagName("t");
        for (let j = 0; j < tNodes.length; j++) {
          val += tNodes[j].textContent || "";
        }
      } else {
        const vNode = cell.getElementsByTagName("v")[0];
        const rawVal = vNode?.textContent || "";
        if (cellType === "s") {
          const idx = Number(rawVal);
          val = Number.isFinite(idx) ? (sharedStrings[idx] ?? "") : "";
        } else {
          val = rawVal;
        }
      }

      while (rowArr.length <= colIdx) rowArr.push("");
      rowArr[colIdx] = val.trim();
    }

    if (rowArr.some((v) => v.length > 0)) {
      grid.push(rowArr);
    }
  }

  return grid;
}

/**
 * Convert a 2D spreadsheet grid (first row = headers) into typed employee import rows.
 */
export function convertGridToEmployees(grid: string[][]): {
  rows: ParsedEmployeeImportRow[];
  skippedCount: number;
  detectedColumns: string[];
} {
  if (grid.length < 2) {
    return { rows: [], skippedCount: 0, detectedColumns: [] };
  }

  const headers = grid[0];
  const mapping = mapHeadersToSchema(headers);
  const detectedColumns = Object.keys(mapping);

  if (mapping.full_name === undefined && mapping.email === undefined) {
    throw new Error(
      "Could not detect 'full_name' or 'email' columns. Please include column headers like: full_name, email, employee_id, department, designation.",
    );
  }

  const rows: ParsedEmployeeImportRow[] = [];
  let skippedCount = 0;

  for (let i = 1; i < grid.length; i++) {
    const row = grid[i];
    const getVal = (key: keyof ParsedEmployeeImportRow) => {
      const idx = mapping[key];
      return idx !== undefined ? (row[idx] || "").trim() : "";
    };

    const full_name = getVal("full_name");
    const email = getVal("email").toLowerCase();

    if (!full_name || !email) {
      skippedCount++;
      continue;
    }

    rows.push({
      full_name,
      email,
      employee_id:
        getVal("employee_id") || `EMP-${Math.floor(1000 + Math.random() * 9000)}`,
      department: getVal("department") || "General",
      designation: getVal("designation") || "Staff",
      phone: getVal("phone") || null,
      location: getVal("location") || null,
    });
  }

  return { rows, skippedCount, detectedColumns };
}

export async function parseEmployeeImportFile(file: File) {
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".xlsx")) {
    const buffer = await file.arrayBuffer();
    const grid = await parseXlsxRows(buffer);
    return convertGridToEmployees(grid);
  }
  if (lower.endsWith(".xls")) {
    throw new Error(
      "Legacy binary .xls format is not supported. Please save as .xlsx (Excel Workbook) or .csv.",
    );
  }
  const text = await file.text();
  const grid = parseDelimitedRows(text);
  return convertGridToEmployees(grid);
}

export function downloadEmployeeImportTemplate() {
  const csv = [
    "full_name,email,employee_id,department,designation,phone,location",
    "Dr. Alice Smith,alice@org.in,EMP-101,Cardiology,Senior Doctor,+91 9876543210,Mumbai",
    "Bob Kumar,bob@org.in,EMP-102,Operations,Staff Coordinator,+91 9876543211,Delhi",
  ].join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "family_employee_import_template.csv";
  a.click();
  URL.revokeObjectURL(url);
}
