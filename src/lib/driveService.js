/**
 * Google Drive and Sheets API integration service
 * Uses OAuth 2.0 access token for authentication
 */

/**
 * Lists all non-trashed folders in the user's Google Drive
 * @param {string} accessToken - Google OAuth access token
 * @returns {Promise<Array<{id: string, name: string, parents: string[]}>>} Array of folder objects
 */
export async function listDriveFolders(accessToken) {
    const url = new URL('https://www.googleapis.com/drive/v3/files');
    url.searchParams.append('q', "mimeType='application/vnd.google-apps.folder' and trashed=false");
    url.searchParams.append('fields', 'files(id,name,parents)');
    url.searchParams.append('pageSize', '50');

    const response = await fetch(url.toString(), {
        headers: {
            Authorization: `Bearer ${accessToken}`,
        },
    });

    if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(`Failed to list folders: ${errorData.error?.message || response.statusText}`);
    }

    const data = await response.json();
    return data.files || [];
}

/**
 * Creates a new folder in Google Drive
 * @param {string} accessToken - Google OAuth access token
 * @param {string} folderName - Name of the new folder
 * @param {string|null} parentId - Optional parent folder ID (null for root)
 * @returns {Promise<{id: string, name: string}>} Created folder ID and name
 */
export async function createDriveFolder(accessToken, folderName, parentId = null) {
    const url = 'https://www.googleapis.com/drive/v3/files';
    const body = {
        name: folderName,
        mimeType: 'application/vnd.google-apps.folder',
    };
    if (parentId) {
        body.parents = [parentId];
    }

    const response = await fetch(url, {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
    });

    if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(`Failed to create folder: ${errorData.error?.message || response.statusText}`);
    }

    const data = await response.json();
    return { id: data.id, name: data.name };
}

/**
 * Creates a new Google Spreadsheet and moves it to the specified Drive folder
 * @param {string} accessToken - Google OAuth access token
 * @param {string} title - Spreadsheet title
 * @param {string} parentFolderId - ID of the folder where the spreadsheet should be placed
 * @returns {Promise<{spreadsheetId: string, spreadsheetUrl: string}>} Spreadsheet ID and URL
 */
export async function createSpreadsheet(accessToken, title, parentFolderId) {
    // Step 1: Create the spreadsheet using Sheets API
    const sheetsUrl = 'https://sheets.googleapis.com/v4/spreadsheets';
    const createResponse = await fetch(sheetsUrl, {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            properties: { title },
        }),
    });

    if (!createResponse.ok) {
        const errorData = await createResponse.json().catch(() => ({}));
        throw new Error(`Failed to create spreadsheet: ${errorData.error?.message || createResponse.statusText}`);
    }

    const spreadsheet = await createResponse.json();
    const spreadsheetId = spreadsheet.spreadsheetId;
    const spreadsheetUrl = spreadsheet.spreadsheetUrl;

    // Step 2: Move the spreadsheet to the specified folder using Drive API
    const driveUrl = `https://www.googleapis.com/drive/v3/files/${spreadsheetId}?addParents=${encodeURIComponent(parentFolderId)}&removeParents=root`;
    const moveResponse = await fetch(driveUrl, {
        method: 'PATCH',
        headers: {
            Authorization: `Bearer ${accessToken}`,
        },
    });

    if (!moveResponse.ok) {
        // Non-critical error, spreadsheet exists but not moved to folder
        console.warn('Spreadsheet created but failed to move to folder:', await moveResponse.text().catch(() => 'Unknown error'));
    }

    return { spreadsheetId, spreadsheetUrl };
}

/**
 * Writes headers and data rows to a Google Sheet
 * @param {string} accessToken - Google OAuth access token
 * @param {string} spreadsheetId - ID of the spreadsheet
 * @param {string} sheetName - Desired sheet name (renames 'Sheet1' if different)
 * @param {string[]} headers - Column headers (first row)
 * @param {Array<Array<any>>} rows - Array of rows (each row is an array of values)
 * @returns {Promise<object>} Sheets API update response
 */
export async function writeSheetData(accessToken, spreadsheetId, sheetName, headers, rows) {
    // Step 1: Rename the first sheet if sheetName is not 'Sheet1'
    if (sheetName && sheetName !== 'Sheet1') {
        const batchUpdateUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`;
        const batchUpdateBody = {
            requests: [
                {
                    updateSheetProperties: {
                        properties: {
                            sheetId: 0, // First sheet always has ID 0 for a new spreadsheet
                            title: sheetName,
                        },
                        fields: 'title',
                    },
                },
            ],
        };

        const renameResponse = await fetch(batchUpdateUrl, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(batchUpdateBody),
        });

        if (!renameResponse.ok) {
            const errorData = await renameResponse.json().catch(() => ({}));
            throw new Error(`Failed to rename sheet: ${errorData.error?.message || renameResponse.statusText}`);
        }
    }

    // Step 2: Write data to range A1
    const values = [headers, ...rows];
    const writeUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/A1?valueInputOption=RAW`;
    const writeResponse = await fetch(writeUrl, {
        method: 'PUT',
        headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ values }),
    });

    if (!writeResponse.ok) {
        const errorData = await writeResponse.json().catch(() => ({}));
        throw new Error(`Failed to write data to sheet: ${errorData.error?.message || writeResponse.statusText}`);
    }

    return writeResponse.json();
}

export async function addSheetAndWrite(accessToken, spreadsheetId, sheetTitle, values) {
    // Step 1: Add a new sheet tab
    const batchUpdateUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`;
    const addResponse = await fetch(batchUpdateUrl, {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            requests: [{ addSheet: { properties: { title: sheetTitle } } }],
        }),
    });
    if (!addResponse.ok) {
        const errorData = await addResponse.json().catch(() => ({}));
        throw new Error(`Failed to add sheet: ${errorData.error?.message || addResponse.statusText}`);
    }

    // Step 2: Write values to the new sheet
    const writeUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(sheetTitle + '!A1')}?valueInputOption=RAW`;
    const writeResponse = await fetch(writeUrl, {
        method: 'PUT',
        headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ values }),
    });
    if (!writeResponse.ok) {
        const errorData = await writeResponse.json().catch(() => ({}));
        throw new Error(`Failed to write to sheet: ${errorData.error?.message || writeResponse.statusText}`);
    }
    return writeResponse.json();
}