"use client";

import { Download, FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui";
import { VARIANCE_HEADERS, varianceCsv, varianceRows } from "@/lib/variance-csv";
import type { VarianceRow } from "@/types/app";

function download(content: BlobPart, type: string, filename: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const escXml = (v: unknown) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function ExportButtons({ rows, date }: { rows: VarianceRow[]; date: string }) {
  function csv() {
    download(varianceCsv(rows), "text/csv;charset=utf-8", `stock-variance-${date}.csv`);
  }

  function excel() {
    // SpreadsheetML (.xls) — Excel/Numbers/Google Sheets បើកបាន មិនត្រូវការ library
    const cell = (v: unknown) =>
      typeof v === "number"
        ? `<Cell><Data ss:Type="Number">${v}</Data></Cell>`
        : `<Cell><Data ss:Type="String">${escXml(v)}</Data></Cell>`;
    const xmlRows = [VARIANCE_HEADERS, ...varianceRows(rows)].map((r) => `<Row>${r.map(cell).join("")}</Row>`).join("");
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
<Worksheet ss:Name="Variance ${date}"><Table>${xmlRows}</Table></Worksheet>
</Workbook>`;
    download(xml, "application/vnd.ms-excel", `stock-variance-${date}.xls`);
  }

  return (
    <div className="flex gap-2">
      <Button variant="secondary" onClick={csv} disabled={!rows.length}>
        <Download className="h-4 w-4" /> CSV
      </Button>
      <Button variant="secondary" onClick={excel} disabled={!rows.length}>
        <FileSpreadsheet className="h-4 w-4" /> Excel
      </Button>
    </div>
  );
}
