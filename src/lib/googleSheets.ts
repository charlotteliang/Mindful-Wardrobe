import { WardrobeItem } from '../types';

const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

async function sheetsFetch(accessToken: string, url: string, init?: RequestInit) {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Google Sheets API error (${res.status}): ${body || res.statusText}`);
  }
  return res.json();
}

/**
 * Creates a new spreadsheet in the signed-in user's own Google Drive
 * (via the narrow `drive.file` OAuth scope) and returns its spreadsheetId.
 */
export async function createWardrobeSheet(accessToken: string, title: string): Promise<string> {
  const data = await sheetsFetch(accessToken, SHEETS_API_BASE, {
    method: 'POST',
    body: JSON.stringify({
      properties: { title },
      sheets: [{ properties: { title: 'Items' } }],
    }),
  });
  return data.spreadsheetId as string;
}

const ITEM_HEADERS = ['Category', 'Sub Category', 'Brand', 'Color', 'Pattern', 'Quantity', 'Use Cases', 'Tags', 'Date Added'];
const DATE_ADDED_COLUMN_INDEX = ITEM_HEADERS.length - 1;

/**
 * Convert a JS timestamp to a Google Sheets date serial (days since 1899-12-30,
 * in local time), so the sheet stores a real date-time it can sort, filter and
 * do date math on, with the exact time preserved.
 */
function toSheetsSerial(ts: number): number {
  const local = ts - new Date(ts).getTimezoneOffset() * 60_000;
  return local / 86_400_000 + 25_569;
}

function itemToRow(item: WardrobeItem): (string | number)[] {
  return [
    item.category,
    item.subCategory,
    item.brand || '',
    item.color,
    item.pattern,
    item.quantity || 1,
    (item.useCases || []).join(', '),
    (item.tags || []).join(', '),
    item.createdAt ? toSheetsSerial(item.createdAt) : '',
  ];
}

export class SheetNotFoundError extends Error {}

/**
 * Replaces the contents of the "Items" tab with the current wardrobe data.
 * Clears old rows first so deleted items don't linger, and formats the
 * Date Added column as a date-time. Throws SheetNotFoundError if the
 * spreadsheet (or its Items tab) no longer exists, e.g. it was deleted.
 */
export async function writeItemsToSheet(accessToken: string, spreadsheetId: string, items: WardrobeItem[]): Promise<void> {
  let meta: any;
  try {
    meta = await sheetsFetch(accessToken, `${SHEETS_API_BASE}/${spreadsheetId}?fields=sheets.properties`);
  } catch (err) {
    if (err instanceof Error && /\((403|404)\)/.test(err.message)) {
      throw new SheetNotFoundError('Wardrobe sheet not found');
    }
    throw err;
  }
  const itemsTab = (meta.sheets || []).find((sh: any) => sh.properties?.title === 'Items');
  if (!itemsTab) throw new SheetNotFoundError('Items tab not found');
  const tabId = itemsTab.properties.sheetId;

  await sheetsFetch(accessToken, `${SHEETS_API_BASE}/${spreadsheetId}/values/Items:clear`, { method: 'POST' });

  const sorted = [...items].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const values = [ITEM_HEADERS, ...sorted.map(itemToRow)];
  await sheetsFetch(
    accessToken,
    `${SHEETS_API_BASE}/${spreadsheetId}/values/Items!A1?valueInputOption=RAW`,
    { method: 'PUT', body: JSON.stringify({ values }) }
  );

  await sheetsFetch(accessToken, `${SHEETS_API_BASE}/${spreadsheetId}:batchUpdate`, {
    method: 'POST',
    body: JSON.stringify({
      requests: [
        {
          repeatCell: {
            range: { sheetId: tabId, startRowIndex: 1, startColumnIndex: DATE_ADDED_COLUMN_INDEX, endColumnIndex: DATE_ADDED_COLUMN_INDEX + 1 },
            cell: { userEnteredFormat: { numberFormat: { type: 'DATE_TIME', pattern: 'yyyy-mm-dd hh:mm:ss' } } },
            fields: 'userEnteredFormat.numberFormat',
          },
        },
        {
          repeatCell: {
            range: { sheetId: tabId, startRowIndex: 0, endRowIndex: 1 },
            cell: { userEnteredFormat: { textFormat: { bold: true } } },
            fields: 'userEnteredFormat.textFormat.bold',
          },
        },
        {
          updateSheetProperties: {
            properties: { sheetId: tabId, gridProperties: { frozenRowCount: 1 } },
            fields: 'gridProperties.frozenRowCount',
          },
        },
      ],
    }),
  });
}

export function getSheetUrl(spreadsheetId: string): string {
  return `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;
}
