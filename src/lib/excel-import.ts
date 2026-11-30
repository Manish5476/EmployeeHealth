/**
 * Zero-dependency browser-native Excel (.xlsx) & CSV/TSV parser + .xlsx template generator
 * Maps flexible spreadsheet column headers to the `employees` schema.
 */
import { SimpleZipBuilder } from "./zip-builder";

export interface ParsedEmployeeImportRow {
  full_name: string;
  email: string;
  employee_id: string;
  department: string;
  designation: string;
  date_of_birth: string | null;
  address: string | null;
  phone: string | null;
  emergency_phone: string | null;
  blood_group: string | null;
  office_phone: string | null;
  location: string | null;
}

const HEADER_ALIASES: Record<keyof ParsedEmployeeImportRow, string[]> = {
  full_name: ["full_name", "fullname", "name", "employeename", "membername", "staffname"],
  email: ["email", "emailaddress", "officialemail", "mail", "emailid"],
  employee_id: ["employee_id", "employeeid", "empid", "empcode", "code", "id", "staffid"],
  department: ["department", "dept", "division", "team"],
  designation: ["designation", "role", "title", "jobtitle", "position"],
  date_of_birth: ["date_of_birth", "dateofbirth", "dob", "birthdate", "birthday"],
  address: ["address", "homeaddress", "residentialaddress", "streetaddress"],
  phone: ["phone", "phonenumber", "mobile", "mobilenumber", "contact", "contactnumber"],
  emergency_phone: [
    "emergency_phone",
    "emergencyphone",
    "emergencymobile",
    "emergencymobilenumber",
    "emergencycontact",
    "icephone",
  ],
  blood_group: ["blood_group", "bloodgroup", "bloodtype", "blood"],
  office_phone: ["office_phone", "officephone", "officephonenumber", "workphone", "deskphone"],
  location: ["location", "city", "office", "branch", "site"],
};

function normalizeDateInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const dmy = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmy) {
    const [, dd, mm, yyyy] = dmy;
    return `${yyyy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`;
  }
  return null;
}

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
      date_of_birth: normalizeDateInput(getVal("date_of_birth")),
      address: getVal("address") || null,
      phone: getVal("phone") || null,
      emergency_phone: getVal("emergency_phone") || null,
      blood_group: getVal("blood_group") || null,
      office_phone: getVal("office_phone") || null,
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

function escapeXml(val: string): string {
  return val
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function indexToColLetters(idx: number): string {
  let n = idx + 1;
  let letters = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

/**
 * Build a genuine OOXML .xlsx Excel Workbook buffer with fixed schema headers.
 */
export function buildEmployeeImportXlsxBytes(): Uint8Array {
  const rows: string[][] = [
    [
      "full_name",
      "email",
      "employee_id",
      "department",
      "designation",
      "date_of_birth",
      "blood_group",
      "phone",
      "emergency_phone",
      "office_phone",
      "address",
      "location",
    ],
    [
      "Dr. Alice Smith",
      "alice@org.in",
      "EMP-101",
      "Cardiology",
      "Senior Doctor",
      "1990-05-14",
      "O+",
      "+91 9876543210",
      "+91 9876500001",
      "022-40001234",
      "42 Marine Drive, Mumbai",
      "Mumbai",
    ],
    [
      "Bob Kumar",
      "bob@org.in",
      "EMP-102",
      "Operations",
      "Staff Coordinator",
      "1994-11-20",
      "B+",
      "+91 9876543211",
      "+91 9876500002",
      "011-40005678",
      "18 Connaught Place, Delhi",
      "Delhi",
    ],
  ];

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Employees" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><name val="Calibri"/></font>
  </fonts>
  <fills count="2">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
  </fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="2">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
  </cellXfs>
</styleSheet>`;

  const rowsXml = rows
    .map((row, rIdx) => {
      const cellsXml = row
        .map((val, cIdx) => {
          const ref = `${indexToColLetters(cIdx)}${rIdx + 1}`;
          const styleAttr = rIdx === 0 ? ` s="1"` : "";
          return `<c r="${ref}" t="inlineStr"${styleAttr}><is><t>${escapeXml(val)}</t></is></c>`;
        })
        .join("");
      return `<row r="${rIdx + 1}">${cellsXml}</row>`;
    })
    .join("");

  const sheet1Xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
  <sheetData>${rowsXml}</sheetData>
</worksheet>`;

  const zip = new SimpleZipBuilder();
  const enc = new TextEncoder();
  zip.addFile("[Content_Types].xml", enc.encode(contentTypesXml));
  zip.addFile("_rels/.rels", enc.encode(rootRelsXml));
  zip.addFile("xl/workbook.xml", enc.encode(workbookXml));
  zip.addFile("xl/_rels/workbook.xml.rels", enc.encode(workbookRelsXml));
  zip.addFile("xl/styles.xml", enc.encode(stylesXml));
  zip.addFile("xl/worksheets/sheet1.xml", enc.encode(sheet1Xml));

  return zip.buildUint8Array();
}

export function downloadEmployeeImportTemplate() {
  const bytes = buildEmployeeImportXlsxBytes();
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "family_employee_import_template.xlsx";
  a.click();
  URL.revokeObjectURL(url);
}
