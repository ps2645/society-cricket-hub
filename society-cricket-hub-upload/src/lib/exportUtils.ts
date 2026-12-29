import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";

export interface ExportMeta {
  societyName?: string;
  tournamentName?: string;
  title: string;
  subtitle?: string;
  generatedByTag?: string;
  filename: string;
}

export interface SheetSpec {
  sheetName: string;
  headers: string[];
  rows: (string | number | boolean | null | undefined)[][];
}

export function exportToExcel(meta: ExportMeta, sheets: SheetSpec[]) {
  const wb = XLSX.utils.book_new();

  for (const sheet of sheets) {
    const headerBanner = [
      [`${meta.societyName || "Society Cricket Hub"} - ${meta.tournamentName || "Tournament"}`],
      [meta.title, meta.subtitle || "", `Generated: ${new Date().toLocaleString()}`, `By: ${meta.generatedByTag || "Public Viewer"}`],
      [],
      sheet.headers,
      ...sheet.rows.map((r) => r.map((cell) => (cell === null || cell === undefined ? "" : cell))),
    ];
    const ws = XLSX.utils.aoa_to_sheet(headerBanner);
    ws["!cols"] = sheet.headers.map((h, idx) => {
      const maxLen = Math.max(
        h.length,
        ...sheet.rows.map((r) => String(r[idx] ?? "").length)
      );
      return { wch: Math.min(Math.max(maxLen + 3, 12), 40) };
    });
    const safeName = sheet.sheetName.slice(0, 31).replace(/[\\/*?:[\]]/g, "_");
    XLSX.utils.book_append_sheet(wb, ws, safeName);
  }

  XLSX.writeFile(wb, `${meta.filename}.xlsx`);
}

export function exportToPdf(
  meta: ExportMeta,
  tables: { heading?: string; headers: string[]; rows: (string | number | boolean | null | undefined)[][] }[],
  landscape = false
) {
  const doc = new jsPDF({ orientation: landscape ? "landscape" : "portrait", unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header bar
  doc.setFillColor(6, 78, 59);
  doc.rect(0, 0, pageWidth, 64, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.setFont("helvetica", "bold");
  doc.text(`${meta.societyName || "Society Cricket"} • ${meta.tournamentName || "Tournament"}`, 32, 26);

  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.text(meta.title, 32, 44);

  doc.setFontSize(8.5);
  const rightInfo = `${new Date().toLocaleString()} | Tag: ${meta.generatedByTag || "Viewer"}`;
  doc.text(rightInfo, pageWidth - 32, 44, { align: "right" });

  let cursorY = 82;

  if (meta.subtitle) {
    doc.setTextColor(55, 65, 81);
    doc.setFontSize(9.5);
    doc.text(meta.subtitle, 32, cursorY);
    cursorY += 18;
  }

  for (const tbl of tables) {
    if (tbl.heading) {
      if (cursorY > doc.internal.pageSize.getHeight() - 80) {
        doc.addPage();
        cursorY = 40;
      }
      doc.setTextColor(17, 24, 39);
      doc.setFontSize(11);
      doc.setFont("helvetica", "bold");
      doc.text(tbl.heading, 32, cursorY);
      cursorY += 8;
    }

    autoTable(doc, {
      startY: cursorY,
      head: [tbl.headers],
      body: tbl.rows.map((r) => r.map((c) => (c === null || c === undefined ? "" : String(c)))),
      styles: { fontSize: 8, cellPadding: 4, textColor: [31, 41, 55] },
      headStyles: { fillColor: [5, 150, 105], textColor: [255, 255, 255], fontStyle: "bold" },
      alternateRowStyles: { fillColor: [243, 244, 246] },
      margin: { left: 32, right: 32 },
    });

    const lastAuto = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable;
    cursorY = (lastAuto?.finalY ?? cursorY) + 22;
  }

  doc.save(`${meta.filename}.pdf`);
}
