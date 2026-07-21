const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');

const tempDir = path.join(process.cwd(), '.tmp-import-check');
fs.mkdirSync(tempDir, { recursive: true });
const xlsxPath = path.join(tempDir, 'sample-ah.xlsx');
const csvPath = path.join(tempDir, 'sample-ah.csv');

const rows = [
  Array(34).fill('').map((_, index) => index === 33 ? 'Serial' : ''),
  Array(34).fill('').map((_, index) => index === 33 ? 'FHTT9A19A730' : ''),
  Array(34).fill('').map((_, index) => index === 33 ? 'FHTT9A19A731' : ''),
];

const ws = XLSX.utils.aoa_to_sheet(rows);
const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
const xlsxBuffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
fs.writeFileSync(xlsxPath, xlsxBuffer);
fs.writeFileSync(csvPath, XLSX.utils.sheet_to_csv(ws, { FS: ',', RS: '\n', blankrows: false }));

function parseExcel() {
  const buffer = fs.readFileSync(xlsxPath);
  const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: true });
  const worksheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows2 = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });
  let detectedSerialIndex = null;
  if (rows2[0] && rows2[0].length > 0) {
    const normalizedHeaderRow = rows2[0].map((value) => value !== undefined && value !== null ? String(value).trim() : '');
    detectedSerialIndex = normalizedHeaderRow.findIndex((value) => /serial/i.test(value));
  }

  const serials = [];
  for (let i = 0; i < rows2.length; i++) {
    const row = rows2[i] || [];
    const normalizedRow = row.map((value) => value !== undefined && value !== null ? String(value).trim() : '');
    const snValue = detectedSerialIndex !== null && normalizedRow[detectedSerialIndex] !== undefined
      ? normalizedRow[detectedSerialIndex]
      : normalizedRow[33];
    const normalizedSn = snValue !== undefined && snValue !== null ? String(snValue).trim() : '';
    if (normalizedSn) {
      serials.push(normalizedSn);
    }
  }
  return serials;
}

function parseCsv() {
  const csvText = fs.readFileSync(csvPath, 'utf8');
  const lines = csvText.split(/\r?\n/).filter(Boolean);
  const serials = [];
  let detectedSerialIndex = null;
  for (let i = 0; i < lines.length; i++) {
    const values = lines[i].split(',');
    const normalized = values.map((value) => value !== undefined && value !== null ? String(value).trim() : '');
    if (i === 0) {
      detectedSerialIndex = normalized.findIndex((value) => /serial/i.test(value));
    }
    const snValue = detectedSerialIndex !== null && normalized[detectedSerialIndex] !== undefined
      ? normalized[detectedSerialIndex]
      : normalized[33];
    const normalizedSn = snValue !== undefined && snValue !== null ? String(snValue).trim() : '';
    if (normalizedSn) {
      serials.push(normalizedSn);
    }
  }
  return serials;
}

console.log('excel serials:', parseExcel());
console.log('csv serials:', parseCsv());
