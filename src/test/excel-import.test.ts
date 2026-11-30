import { describe, it, expect } from "vitest";
import {
  buildEmployeeImportXlsxBytes,
  convertGridToEmployees,
  parseDelimitedRows,
  parseXlsxRows,
} from "../lib/excel-import";
import { SimpleZipBuilder } from "../lib/zip-builder";

describe("Excel (.xlsx) & CSV Employee Import", () => {
  it("parses CSV with flexible column aliases into employees schema", () => {
    const csv = [
      "Full Name,Email ID,Emp Code,Dept,Role,Mobile,City",
      "Dr. Alice Smith,ALICE@ORG.IN,EMP-101,Cardiology,Doctor,+91 9876543210,Mumbai",
      "Bob Kumar,bob@org.in,,Operations,Coordinator,,",
    ].join("\n");

    const grid = parseDelimitedRows(csv);
    const { rows, skippedCount } = convertGridToEmployees(grid);

    expect(skippedCount).toBe(0);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual({
      full_name: "Dr. Alice Smith",
      email: "alice@org.in",
      employee_id: "EMP-101",
      department: "Cardiology",
      designation: "Doctor",
      date_of_birth: null,
      blood_group: null,
      phone: "+91 9876543210",
      emergency_phone: null,
      office_phone: null,
      address: null,
      location: "Mumbai",
    });
    expect(rows[1].email).toBe("bob@org.in");
    expect(rows[1].employee_id).toMatch(/^EMP-\d{4}$/);
  });

  it("parses an OOXML .xlsx ZIP workbook with sharedStrings and sheet1.xml", async () => {
    const zip = new SimpleZipBuilder();
    const enc = new TextEncoder();

    const sharedStringsXml = `<?xml version="1.0" encoding="UTF-8"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <si><t>full_name</t></si>
  <si><t>email</t></si>
  <si><t>employee_id</t></si>
  <si><t>department</t></si>
  <si><t>designation</t></si>
  <si><t>Nehal Singh</t></si>
  <si><t>nehal@org.in</t></si>
  <si><t>EMP-002</t></si>
  <si><t>Maths</t></si>
  <si><t>Administrator</t></si>
</sst>`;

    const sheet1Xml = `<?xml version="1.0" encoding="UTF-8"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    <row r="1">
      <c r="A1" t="s"><v>0</v></c>
      <c r="B1" t="s"><v>1</v></c>
      <c r="C1" t="s"><v>2</v></c>
      <c r="D1" t="s"><v>3</v></c>
      <c r="E1" t="s"><v>4</v></c>
    </row>
    <row r="2">
      <c r="A2" t="s"><v>5</v></c>
      <c r="B2" t="s"><v>6</v></c>
      <c r="C2" t="s"><v>7</v></c>
      <c r="D2" t="s"><v>8</v></c>
      <c r="E2" t="s"><v>9</v></c>
    </row>
  </sheetData>
</worksheet>`;

    zip.addFile("xl/sharedStrings.xml", enc.encode(sharedStringsXml));
    zip.addFile("xl/worksheets/sheet1.xml", enc.encode(sheet1Xml));

    const bytes = zip.buildUint8Array();
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    const grid = await parseXlsxRows(buffer);
    const { rows } = convertGridToEmployees(grid);

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      full_name: "Nehal Singh",
      email: "nehal@org.in",
      employee_id: "EMP-002",
      department: "Maths",
      designation: "Administrator",
    });
  });

  it("generates a valid .xlsx template that round-trips cleanly back through parseXlsxRows", async () => {
    const bytes = buildEmployeeImportXlsxBytes();
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    const grid = await parseXlsxRows(buffer);
    const { rows } = convertGridToEmployees(grid);

    expect(grid[0]).toEqual([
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
    ]);
    expect(rows).toHaveLength(2);
    expect(rows[0].full_name).toBe("Dr. Alice Smith");
    expect(rows[1].email).toBe("bob@org.in");
  });
});
