/**
 * ============================================================================
 * ELROOMEY TRAVEL — BACKEND BOOKING BARU (ELROOMEY DATABASE)
 * ============================================================================
 * Spreadsheet ID : 1O9Eguym10JhbEELsW6zGins9OLzyp7rMg9zGWXMd7Ss
 * Nama Tab       : DATA ORDER ELROOMEY
 * Kolom A - P    :
 *   A: Timestamp
 *   B: Tanggal Keberangkatan
 *   C: Jam Penjemputan
 *   D: Kode Pesawat
 *   E: Nama Pemesan
 *   F: Nomor WhatsApp
 *   G: Jumlah Penumpang
 *   H: Alamat Jemput
 *   I: Alamat Tujuan
 *   J: Barang Bawaan
 *   K: Paket Travel
 *   L: Paket Perjalanan
 *   M: Info Travel
 *   N: Catatan Tambahan
 *   O: Booking ID
 *   P: Harga Perjalanan
 * ============================================================================
 */

const SPREADSHEET_ID = "1O9Eguym10JhbEELsW6zGins9OLzyp7rMg9zGWXMd7Ss";
const SHEET_NAME = "DATA ORDER ELROOMEY";
const FINANCE_SHEET_NAME = "ADMIN FINANCE";

const EXPECTED_HEADERS = [
  "Timestamp",
  "Tanggal Keberangkatan",
  "Jam Penjemputan",
  "Kode Pesawat",
  "Nama Pemesan",
  "Nomor WhatsApp",
  "Jumlah Penumpang",
  "Alamat Jemput",
  "Alamat Tujuan",
  "Barang Bawaan",
  "Paket Travel",
  "Paket Perjalanan",
  "Info Travel",
  "Catatan Tambahan",
  "Booking ID",
  "Harga Perjalanan"
];

/**
 * Fungsi pertama di file: cukup klik Run untuk menguji 1 baris percobaan.
 */
function testBookingInsert() {
  const samplePayload = {
    tanggalKeberangkatan: "2026-12-10",
    jamPenjemputan: "08:00",
    kodePesawat: "GA-312",
    namaPemesan: "TES SISTEM ELROOMEY",
    noWhatsapp: "081234567890",
    jumlahPenumpang: "2",
    alamatJemput: "Kota Malang",
    alamatTujuan: "Bandara Juanda",
    barangBawaan: "1 Koper",
    paketTravel: "Reguler",
    paketPerjalanan: "Sekali Jalan",
    infoTravel: "Website",
    catatanTambahan: "Tes integrasi backend baru",
    hargaTravel: 150000
  };

  try {
    const result = saveBookingRecord_(samplePayload);
    Logger.log(
      "BERHASIL menulis ke baris " + result.row + " tab '" + result.sheetName +
      "' & baris " + result.financeRow + " tab '" + result.financeSheetName +
      "' | Booking ID: " + result.bookingId
    );
    return result;
  } catch (err) {
    Logger.log("GAGAL testBookingInsert: " + (err && err.message ? err.message : err));
    throw err;
  }
}

/**
 * Endpoint GET untuk pengecekan cepat apakah Web App aktif.
 */
function doGet() {
  return jsonResponse_({
    ok: true,
    service: "Elroomey Travel Booking Backend",
    spreadsheetId: SPREADSHEET_ID,
    sheetName: SHEET_NAME,
    financeSheetName: FINANCE_SHEET_NAME,
    timestamp: new Date().toISOString()
  });
}

/**
 * Endpoint POST utama untuk menerima data booking dari website GitHub Pages.
 */
function doPost(e) {
  try {
    const payload = parseRequestPayload_(e);
    const result = saveBookingRecord_(payload);
    return jsonResponse_(result);
  } catch (err) {
    Logger.log("ERROR doPost: " + (err && err.stack ? err.stack : err));
    return jsonResponse_({
      ok: false,
      error: err && err.message ? err.message : "Terjadi kesalahan saat memproses booking."
    });
  }
}

/**
 * Menyimpan 1 data booking ke tab DATA ORDER ELROOMEY (kolom A sampai P),
 * lalu otomatis membuat 1 baris baru di tab ADMIN FINANCE (kolom A-D & rumus I).
 */
function saveBookingRecord_(data) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);

  try {
    const ss = getSpreadsheet_();
    const sheet = getSheetByName_(ss, SHEET_NAME);
    const financeSheet = getSheetByName_(ss, FINANCE_SHEET_NAME);
    ensureHeaders_(sheet);

    const existingIds = collectExistingBookingIds_(sheet);
    const now = new Date();
    const bookingId = generateUniqueBookingId_(existingIds, now);
    const safeData = data && typeof data === "object" ? data : {};

    const namaPemesan = cleanText_(safeData.namaPemesan, "");
    const tanggalKeberangkatan = cleanText_(safeData.tanggalKeberangkatan, "");
    const alamatJemput = cleanText_(safeData.alamatJemput, "");
    const alamatTujuan = cleanText_(safeData.alamatTujuan, "");
    const hargaPerjalanan = cleanPriceNumber_(safeData.hargaTravel);

    const row = [
      now,                                           // A: Timestamp
      tanggalKeberangkatan,                          // B: Tanggal Keberangkatan
      cleanText_(safeData.jamPenjemputan, ""),       // C: Jam Penjemputan
      cleanText_(safeData.kodePesawat, "-"),         // D: Kode Pesawat
      namaPemesan,                                   // E: Nama Pemesan
      cleanWhatsapp_(safeData.noWhatsapp),           // F: Nomor WhatsApp
      cleanText_(safeData.jumlahPenumpang, ""),      // G: Jumlah Penumpang
      alamatJemput,                                  // H: Alamat Jemput
      alamatTujuan,                                  // I: Alamat Tujuan
      cleanText_(safeData.barangBawaan, "-"),        // J: Barang Bawaan
      cleanText_(safeData.paketTravel, ""),          // K: Paket Travel
      cleanText_(safeData.paketPerjalanan, ""),      // L: Paket Perjalanan
      cleanText_(safeData.infoTravel, ""),           // M: Info Travel
      cleanText_(safeData.catatanTambahan, "-"),     // N: Catatan Tambahan
      bookingId,                                     // O: Booking ID
      hargaPerjalanan                                // P: Harga Perjalanan
    ];

    const beforeLastRow = sheet.getLastRow();
    sheet.appendRow(row);
    SpreadsheetApp.flush();
    const afterLastRow = sheet.getLastRow();

    if (afterLastRow <= beforeLastRow) {
      throw new Error("Baris baru gagal ditambahkan ke spreadsheet.");
    }

    let financeRow;
    try {
      financeRow = appendFinanceRecord_(financeSheet, {
        bookingId: bookingId,
        namaPemesan: namaPemesan,
        tanggalKeberangkatan: tanggalKeberangkatan,
        rute: formatRoute_(alamatJemput, alamatTujuan)
      });
      SpreadsheetApp.flush();
    } catch (finErr) {
      // Rollback baris di DATA ORDER ELROOMEY jika pencatatan ADMIN FINANCE gagal
      try {
        const insertedId = String(sheet.getRange(afterLastRow, 15).getValue() || "").trim();
        if (insertedId === bookingId) {
          sheet.deleteRow(afterLastRow);
          SpreadsheetApp.flush();
        }
      } catch (rollbackErr) {
        Logger.log("PERINGATAN rollback gagal untuk " + bookingId + ": " + rollbackErr);
      }
      throw new Error(
        "Gagal mencatat ke tab '" + FINANCE_SHEET_NAME + "': " +
        (finErr && finErr.message ? finErr.message : finErr)
      );
    }

    return {
      ok: true,
      bookingId: bookingId,
      row: afterLastRow,
      sheetName: sheet.getName(),
      financeRow: financeRow,
      financeSheetName: financeSheet.getName()
    };
  } finally {
    lock.releaseLock();
  }
}

function getSpreadsheet_() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  if (!ss) {
    throw new Error("Spreadsheet ID " + SPREADSHEET_ID + " tidak dapat dibuka.");
  }
  return ss;
}

function getSheetByName_(ss, sheetName) {
  const direct = ss.getSheetByName(sheetName);
  if (direct) return direct;

  // Toleransi spasi berlebih atau huruf besar/kecil pada nama tab
  const targetNormalized = sheetName.trim().toUpperCase();
  const sheets = ss.getSheets();
  for (let i = 0; i < sheets.length; i++) {
    if (sheets[i].getName().trim().toUpperCase() === targetNormalized) {
      return sheets[i];
    }
  }

  const availableNames = sheets.map(function (s) { return s.getName(); }).join(", ");
  throw new Error("Tab '" + sheetName + "' tidak ditemukan. Tab yang ada: " + availableNames);
}

function ensureHeaders_(sheet) {
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, EXPECTED_HEADERS.length).setValues([EXPECTED_HEADERS]);
    sheet.setFrozenRows(1);
    return;
  }

  const hargaHeaderCell = sheet.getRange(1, 16);
  if (String(hargaHeaderCell.getValue() || "").trim() === "") {
    hargaHeaderCell.setValue(EXPECTED_HEADERS[15]);
  }
}

function formatRoute_(alamatJemput, alamatTujuan) {
  if (!alamatJemput && !alamatTujuan) return "";
  return alamatJemput + " → " + alamatTujuan;
}

function appendFinanceRecord_(financeSheet, entry) {
  const bookingId = String(entry.bookingId || "").trim();
  if (!bookingId) {
    throw new Error("Booking ID kosong saat mencatat ke ADMIN FINANCE.");
  }

  const existingRow = findFinanceRowByBookingId_(financeSheet, bookingId);
  if (existingRow !== -1) {
    return existingRow;
  }

  const targetRow = findNextFinanceRow_(financeSheet);
  financeSheet.getRange(targetRow, 1, 1, 4).setValues([[
    bookingId,
    entry.namaPemesan,
    entry.tanggalKeberangkatan,
    entry.rute
  ]]);

  // Pertahankan rumus margin yang sudah ada (mis. I2:I100); isi otomatis jika belum ada (mis. >100)
  const marginCell = financeSheet.getRange(targetRow, 9);
  if (!String(marginCell.getFormula() || "").trim()) {
    marginCell.setFormula("=E" + targetRow + "-G" + targetRow + "-H" + targetRow);
  }

  return targetRow;
}

function findFinanceRowByBookingId_(financeSheet, bookingId) {
  const lastRow = financeSheet.getLastRow();
  if (lastRow <= 1) return -1;

  const normalizedTarget = bookingId.trim().toUpperCase();
  const values = financeSheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (let i = 0; i < values.length; i++) {
    const cellId = String(values[i][0] || "").trim().toUpperCase();
    if (cellId === normalizedTarget) {
      return i + 2;
    }
  }
  return -1;
}

function findNextFinanceRow_(financeSheet) {
  const lastRow = financeSheet.getLastRow();
  if (lastRow <= 1) return 2;

  // Cari baris terakhir yang terisi di kolom A-D agar rumus pre-filled di I2:I100
  // tidak membuat baris baru melompat ke baris 101
  const values = financeSheet.getRange(2, 1, lastRow - 1, 4).getValues();
  for (let i = values.length - 1; i >= 0; i--) {
    const hasData = values[i].some(function (cell) {
      return String(cell === null || cell === undefined ? "" : cell).trim() !== "";
    });
    if (hasData) {
      return i + 3;
    }
  }
  return 2;
}

function parseRequestPayload_(e) {
  if (!e) {
    throw new Error("Request POST kosong (tidak ada data yang diterima).");
  }

  if (e.postData && typeof e.postData.contents === "string" && e.postData.contents.trim() !== "") {
    const raw = e.postData.contents.trim();
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        return parsed;
      }
    } catch (jsonErr) {
      // Lanjut cek e.parameter jika bukan JSON murni
    }
  }

  if (e.parameter && Object.keys(e.parameter).length > 0) {
    return e.parameter;
  }

  throw new Error("Format payload tidak valid atau kosong.");
}

function cleanText_(val, fallback) {
  if (val === null || val === undefined) return fallback;
  const str = String(val).trim();
  return str === "" ? fallback : str;
}

function cleanWhatsapp_(val) {
  if (val === null || val === undefined) return "";
  const str = String(val).trim();
  if (!str) return "";
  if (/^[0+]/.test(str)) {
    return "'" + str;
  }
  return str;
}

function cleanPriceNumber_(val) {
  if (val === null || val === undefined || val === "") return "";
  if (typeof val === "number") {
    return isFinite(val) && val > 0 ? Math.round(val) : "";
  }
  const digits = String(val).replace(/\D/g, "");
  if (!digits) return "";
  const num = parseInt(digits, 10);
  return !isNaN(num) && num > 0 ? num : "";
}

function collectExistingBookingIds_(sheet) {
  const set = new Set();
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return set;

  const bookingIdCol = 15; // Kolom O
  const values = sheet.getRange(2, bookingIdCol, lastRow - 1, 1).getValues();
  for (let i = 0; i < values.length; i++) {
    const id = String(values[i][0] || "").trim();
    if (id) set.add(id);
  }
  return set;
}

function generateUniqueBookingId_(existingSet, seedDate) {
  const dateObj = seedDate instanceof Date && !isNaN(seedDate.getTime()) ? seedDate : new Date();
  const datePart = Utilities.formatDate(dateObj, "Asia/Jakarta", "yyyyMMdd");

  for (let attempt = 0; attempt < 20; attempt++) {
    const token = Utilities.getUuid().replace(/-/g, "").slice(0, 6).toUpperCase();
    const candidate = "ELR-" + datePart + "-" + token;
    if (!existingSet || !existingSet.has(candidate)) {
      return candidate;
    }
  }

  return "ELR-" + datePart + "-" + String(Date.now()).slice(-6);
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
