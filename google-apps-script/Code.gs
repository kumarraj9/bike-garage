/**
 * MotoMitra Pre-Launch Validation — Google Apps Script Web App
 *
 * Deploy as Web App:
 * - Execute as: Me
 * - Who has access: Anyone
 *
 * Required Google Sheet columns added/maintained automatically:
 * - Preferred Pickup Date
 * - Preferred Pickup Time
 * - Pickup Location
 * - Pickup Address
 * - Date Flexibility
 */

const SHEET_NAME = 'Registrations';

const EXPECTED_HEADERS = [
  'Timestamp',
  'Full Name',
  'Phone',
  'Email',
  'Bike Make & Model',
  'Service Interest',
  'Preferred Pickup Date',
  'Preferred Pickup Time',
  'Pickup Location',
  'Pickup Address',
  'Date Flexibility',
];

function getOrCreateSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
  }

  const lastCol = sheet.getLastColumn();
  if (lastCol === 0) {
    sheet.appendRow(EXPECTED_HEADERS);
    sheet.getRange(1, 1, 1, EXPECTED_HEADERS.length).setFontWeight('bold');
    return { sheet, headers: EXPECTED_HEADERS };
  }

  const existingHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  const missingHeaders = EXPECTED_HEADERS.filter((h) => existingHeaders.indexOf(h) === -1);

  if (missingHeaders.length > 0) {
    const startCol = existingHeaders.length + 1;
    sheet.getRange(1, startCol, 1, missingHeaders.length).setValues([missingHeaders]).setFontWeight('bold');
  }

  const updatedHeaders = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  return { sheet, headers: updatedHeaders };
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);

  try {
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    const data = JSON.parse(raw);

    const { sheet, headers } = getOrCreateSheet();

    const valueByHeader = {
      Timestamp: data.Timestamp || new Date().toISOString(),
      'Full Name': data['Full Name'] || data.fullName || '',
      Phone: data.Phone || data.phone || '',
      Email: data.Email || data.email || '',
      'Bike Make & Model': data['Bike Make & Model'] || data.bikeModel || '',
      'Service Interest': data['Service Interest'] || data.serviceInterest || '',
      'Preferred Pickup Date': data['Preferred Pickup Date'] || data.preferredPickupDate || '',
      'Preferred Pickup Time': data['Preferred Pickup Time'] || data.preferredPickupTime || '',
      'Pickup Location': data['Pickup Location'] || data.pickupLocation || '',
      'Pickup Address': data['Pickup Address'] || data.pickupAddress || '',
      'Date Flexibility': data['Date Flexibility'] || data.dateFlexibility || '',
    };

    const row = headers.map((header) =>
      Object.prototype.hasOwnProperty.call(valueByHeader, header) ? valueByHeader[header] : ''
    );

    sheet.appendRow(row);

    return ContentService.createTextOutput(
      JSON.stringify({ result: 'success', message: 'Pre-launch interest recorded.' })
    ).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ result: 'error', message: err.message || 'Unknown error' })
    ).setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}
