/**
 * ============================================================================
 * KIRAYAHUB — GOOGLE APPS SCRIPT BACKEND (Code.gs) — PART B ONLY
 * ============================================================================
 * PURE ROW-AND-COLUMN + MULTIPART FORMDATA ENGINE FOR GOOGLE SHEETS & DRIVE
 *
 * Key Architecture Guarantees:
 * 1. Multipart FormData & File Blobs (No JSON / No Base64 required):
 *    `doPost(e)` parses incoming `multipart/form-data` (FormData) and standard
 *    form fields (`e.parameter`), extracts uploaded image blobs directly,
 *    uploads them to Google Drive, gets their shareable Drive links, and saves
 *    all form fields + Drive links into clean rows and columns.
 * 2. Auto-Creates Separate Tabs (`Property`, `Flat`, `Renter`, `Bills`):
 *    Automatically creates each tab with styled Row 1 headers if it does not
 *    exist yet. Zero single-cell JSON (`PayloadJSON`) anywhere.
 * 3. Dynamic Auto-Columns: Before any write, Row 1 headers are inspected live.
 *    Any new/future field automatically creates a new column in Row 1 and saves
 *    under it without breaking existing rows.
 * 4. Respects Manual Deletions & Ignores Empty Rows: Reads live rows directly
 *    from Google Sheets and skips blank/empty rows cleanly.
 * 5. High Load Safety: All write/update/delete/reset operations run under
 *    `LockService.getScriptLock()` with `SpreadsheetApp.flush()` before release.
 */

var DRIVE_FOLDER_ID = "17gWKZoBMIt4EeHqzjOLJHpRAoRLqlBWF";
var DEFAULT_FOLDER_NAME = "KirayaHub_Uploads";
var SCHEMA_VERSION_KEY = "KIRAYAHUB_SCHEMA_VERSION";
var CURRENT_SCHEMA_VERSION = "4.0";
var SCRIPT_LOCK_TIMEOUT_MS = 30000;
var TIMEZONE_IST = "Asia/Kolkata";
var AUTO_RENTER_UNIQUE_ID_PROP_KEY = "KH_LAST_AUTO_RENTER_UNIQUE_ID";
var AUTO_RENTER_UNIQUE_ID_BASE = 100;

var SHEET_NAMES = {
  PROPERTY: "Property",
  FLAT: "Flat",
  RENTER: "Renter",
  BILLS: "Bills",
  USED_UNIQUE_IDS: "UsedUniqueIDs",
  EXPENSES: "Expenses",
  MESSAGES: "Messages",
  FAMILY_MEMBERS: "FamilyMembers",
  BILL_INSTALLMENTS: "BillInstallments",
  UPLOADS: "DriveUploadsLog",
  UTR_PAYMENTS: "UTRPayments",
  MAINTENANCE_TICKETS: "MaintenanceTickets",
  CONTACT_SETTINGS: "ContactSettings",
  LAND_PLOTS: "Land_Plots",
  LAND_RECEIPTS: "Land_Receipts",
  FORMER_BATAIDARS: "Former_Bataidars",
  FD_PORTFOLIO: "FD_Portfolio",
};

/**
 * Strict fixed Row 1 headers for each tab (ZERO dynamic columns, ZERO snapshot_ columns, ZERO JSON cells).
 */
var SHEET_HEADERS = {
  Property: [
    "ID",
    "Name",
    "Address",
    "UPI_ID",
    "UPI_Display_Name",
    "Owner_Phone",
    "Created_At",
    "Created_At_Ms",
    "Updated_At",
  ],
  Flat: [
    "ID",
    "Property_ID",
    "Flat_Name",
    "Rent_Amount",
    "Renter_Name",
    "Unique ID",
    "Aadhaar_Number",
    "Mobile_Number",
    "Alt_Mobile",
    "Address",
    "Rent_Payment_Mode",
    "Total_Family_Members",
    "Renter_Status",
    "Join_Date",
    "End_Date",
    "Elec_Meter_No",
    "Elec_Rate",
    "Last_Elec_Reading",
    "PNG_No",
    "PNG_Meter_No",
    "PNG_Rate",
    "Last_PNG_Reading",
    "Water_No",
    "Water_Meter_No",
    "Water_Rate",
    "Last_Water_Reading",
    "Last_Reading_Month",
    "Assigned_At_Ms",
    "Balance_Reset_At_Ms",
    "BHK_Flat_Location",
    "BHK_Rooms",
    "BHK_Kitchen",
    "BHK_Bathroom",
    "BHK_Hall",
    "BHK_Summary",
    "Checklist_Ceiling_Fans",
    "Checklist_LED_Bulbs",
    "Checklist_Geyser_Exhaust",
    "Checklist_Door_Keys",
    "Checklist_SubMeter_Seal",
    "Checklist_Wall_Paint_Taps",
    "Checklist_Remarks",
    "Renter_Photo_URL",
    "Aadhaar_Front_URL",
    "Aadhaar_Back_URL",
    "Updated_At",
    "Shift_Text",
    "Opening_Due",
    "Opening_Advance",
    "Carried_Forward_Due",
    "Carried_Forward_Advance",
    "Carried_Forward_Amount",
    "Carried_Forward_Type",
    "Shifted_From_Flat_ID",
    "Shifted_From_Flat_Name",
    "Shifted_From_Property_Name",
    "Shifted_Date",
    "Shifted_To_Flat_ID",
    "Shifted_To_Flat_Name",
    "Shifted_To_Property_Name",
    "Leave_Reason",
  ],
  Renter: [
    "ID",
    "Unique ID",
    "Property_ID",
    "Property_Name",
    "Flat_ID",
    "Flat_Name",
    "Renter_Name",
    "Status",
    "Mobile_Number",
    "Alt_Mobile",
    "Aadhaar_Number",
    "Address",
    "Join_Date",
    "End_Date",
    "Rent_Payment_Mode",
    "Total_Family_Members",
    "Rent_Amount",
    "Elec_Rate",
    "PNG_Rate",
    "Water_Rate",
    "Remaining_Balance",
    "Elec_Meter_No",
    "PNG_Meter_No",
    "Water_Meter_No",
    "Renter_Photo_URL",
    "Renter_Photo_Drive_Link",
    "Aadhaar_Front_URL",
    "Aadhaar_Front_Drive_Link",
    "Aadhaar_Back_URL",
    "Aadhaar_Back_Drive_Link",
    "Updated_At",
    "Shift_Text",
    "Opening_Due",
    "Opening_Advance",
    "Due",
    "Advance",
    "Carried_Forward_Due",
    "Carried_Forward_Advance",
    "Carried_Forward_Amount",
    "Carried_Forward_Type",
    "Shifted_From_Flat_ID",
    "Shifted_From_Flat_Name",
    "Shifted_From_Property_Name",
    "Shifted_Date",
    "Shifted_To_Flat_ID",
    "Shifted_To_Flat_Name",
    "Shifted_To_Property_Name",
    "Leave_Reason",
  ],
  Bills: [
    "ID",
    "Property_ID",
    "Property_Name",
    "Flat_ID",
    "Flat_Name",
    "Unique ID",
    "Renter_Name",
    "Billing_Month",
    "Month_Key",
    "Billing_Date",
    "Base_Rent",
    "Elec_Prev_Reading",
    "Elec_Current_Reading",
    "Elec_Units",
    "Elec_Rate",
    "Elec_Additional",
    "Elec_Charge",
    "Elec_Photo_URL",
    "Elec_Photo_Drive_Link",
    "PNG_Prev_Reading",
    "PNG_Current_Reading",
    "PNG_Units",
    "PNG_Rate",
    "PNG_Additional",
    "PNG_Charge",
    "PNG_Photo_URL",
    "PNG_Photo_Drive_Link",
    "Water_Prev_Reading",
    "Water_Current_Reading",
    "Water_Units",
    "Water_Rate",
    "Water_Additional",
    "Water_Charge",
    "Water_Photo_URL",
    "Water_Photo_Drive_Link",
    "Custom_Charge_Name",
    "Custom_Charge_Type",
    "Custom_Charge_Amount",
    "Late_Fee_Amount",
    "Net_Additional",
    "Carry_Forward_Type",
    "Carry_Forward_Amount",
    "Grand_Total",
    "Amount_Paid",
    "Closing_Balance",
    "Status",
    "Payment_Mode",
    "Payment_Date",
    "Payment_Proof_URL",
    "Payment_Proof_Drive_Link",
    "Notes",
    "UPI_ID",
    "UPI_Display_Name",
    "Owner_Phone",
    "Created_At_Ms",
    "Locked",
    "Updated_At",
    "electricityFixedRate",
    "pngFixedRate",
    "waterFixedRate",
  ],
  UsedUniqueIDs: [
    "Unique ID",
    "Renter_Name",
    "Aadhaar_Number",
    "Property_Name",
    "Flat_Name",
    "Registered_At",
  ],
  Expenses: [
    "ID",
    "Property_ID",
    "Property_Name",
    "Category",
    "Title",
    "Amount",
    "Date",
    "Mode",
    "Notes",
    "Updated_At",
  ],
  Messages: [
    "ID",
    "Property_ID",
    "Flat_ID",
    "Flat_Label",
    "Renter_Name",
    "Sender",
    "Text",
    "Timestamp",
    "Read",
    "Unread",
    "Updated_At",
  ],
  FamilyMembers: [
    "ID",
    "Flat_ID",
    "Name",
    "Relation",
    "Age",
    "Mobile",
    "Aadhaar",
    "Updated_At",
    "History_ID",
    "Unique ID",
  ],
  BillInstallments: [
    "ID",
    "Bill_ID",
    "Flat_ID",
    "Amount",
    "Mode",
    "Date",
    "Note",
    "Updated_At",
  ],
  DriveUploadsLog: [
    "Timestamp",
    "Category",
    "Label",
    "FileName",
    "MimeType",
    "DriveFileId",
    "DriveViewUrl",
    "DirectImageUrl",
  ],
  UTRPayments: [
    "Payment_ID",
    "Renter_Name",
    "Property_Name",
    "Flat_Name",
    "Unique_ID",
    "Amount",
    "UTR_Number",
    "Billing_Month",
    "Receipt_ID",
    "Payment_Date",
    "Payment_Mode",
    "Proof_URL",
    "Proof_File_ID",
    "Status",
    "Rejection_Reason",
    "Target_Bill_ID",
    "Verified_By",
    "Verified_At",
    "Notes",
    "Updated_At",
  ],
  MaintenanceTickets: [
    "Ticket_ID",
    "User_Name",
    "Property_Name",
    "Flat_Name",
    "Unique_ID",
    "Category",
    "Issue",
    "Priority",
    "Status",
    "Admin_Notes",
    "Date",
    "Updated_At",
  ],
  ContactSettings: [
    "Scope_Key",
    "Scope_Label",
    "Contact_Name",
    "Primary_Phone",
    "Email",
    "Secondary_Phone",
    "Address",
    "Updated_By",
    "Updated_At",
  ],
  Land_Plots: [
    "Plot_ID",
    "Owner_Name",
    "Location",
    "Location_Nickname",
    "Area_Decimal",
    "Old_Khata_No",
    "Old_Khesra_No",
    "New_Khata_No",
    "New_Khesra_No",
    "Bataidar_Session_ID",
    "Bataidar_Name",
    "Bataidar_Aadhaar",
    "Bataidar_Mobile",
    "Bataidar_Address",
    "Bataidar_Rate_Per_Decimal",
    "Bataidar_Notes",
    "Bataidar_Rate_History",
    "Bataidar_Assigned_At",
    "Created_At",
    "Updated_At",
  ],
  Land_Receipts: [
    "Receipt_ID",
    "Plot_ID",
    "Bataidar_Session_ID",
    "Bataidar_Name",
    "Bataidar_Mobile",
    "Period_Label",
    "Payment_Date",
    "Payment_Mode",
    "Payment_Status",
    "Plot_Area_Decimal_Snapshot",
    "Rate_Per_Decimal_Snapshot",
    "Total_Bill_Amount",
    "Amount_Paid",
    "Due_Amount",
    "Advance_Amount",
    "Balance_Type",
    "Balance_Amount",
    "Created_At",
    "Created_At_Ms",
    "Updated_At",
  ],
  Former_Bataidars: [
    "Archive_ID",
    "Bataidar_Session_ID",
    "Plot_ID",
    "Plot_Owner_Name",
    "Plot_Location",
    "Plot_Nickname",
    "Area_Decimal",
    "Bataidar_Name",
    "Aadhaar_Number",
    "Mobile_Number",
    "Address",
    "Notes",
    "Last_Rate_Per_Decimal",
    "Rate_History",
    "Total_Billed",
    "Total_Paid",
    "Due_Amount",
    "Advance_Amount",
    "Balance_Type",
    "Receipt_Count",
    "Assigned_At",
    "Removed_At",
    "Removed_At_Ms",
  ],
  FD_Portfolio: [
    "Entry_ID",
    "Source_Place",
    "Utilization_Category",
    "Purpose",
    "Initial_Amount",
    "Start_Date",
    "Interest_Rate",
    "Tenure_Years",
    "Projected_Maturity",
    "Notes",
    "Created_At",
  ],
};

/* ============================================================================
 * SHEET MENU & SAFE NON-DESTRUCTIVE HELPERS
 * ========================================================================== */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("KirayaHub")
    .addItem("Create Missing Sheets Only (Safe)", "ensureAllSheetsExist")
    .addSeparator()
    .addItem("Clear All & Auto-Create Clean Sheets", "setupAndResetAllSheets")
    .addToUi();
}

function ensureAllSheetsExist() {
  return withScriptLock_(function () {
    return ensureAllSheetsExist_();
  });
}

function setupAndResetAllSheets() {
  return withScriptLock_(function () {
    return resetAndBuildSpreadsheet_();
  });
}

function setupEmptySheetsOnly() {
  return setupAndResetAllSheets();
}

/* ============================================================================
 * HIGH-LOAD CONCURRENCY SAFETY (LockService)
 * ========================================================================== */

function withScriptLock_(fn) {
  var lock = LockService.getScriptLock();
  var acquired = false;
  try {
    acquired = lock.tryLock(SCRIPT_LOCK_TIMEOUT_MS);
  } catch (e) {
    return {
      ok: false,
      code: "LOCK_ERROR",
      error: "Unable to acquire script lock: " + (e && e.message ? e.message : String(e)),
    };
  }
  if (!acquired) {
    return {
      ok: false,
      code: "SERVER_BUSY",
      error: "Server is busy processing another update. Please try again in a moment.",
    };
  }
  try {
    var result = fn();
    SpreadsheetApp.flush();
    return result;
  } finally {
    lock.releaseLock();
  }
}

/* ============================================================================
 * MULTIPART / FORMDATA PARSER (REAL FILE BLOBS — NO JSON, NO BASE64)
 * ========================================================================== */

function isMultipartRequest_(e) {
  if (!e || !e.postData) return false;
  var type = String(e.postData.type || "").toLowerCase();
  if (type.indexOf("multipart/form-data") !== -1) return true;
  var contents = String(e.postData.contents || "");
  return (
    contents.indexOf("Content-Disposition: form-data;") !== -1 &&
    contents.indexOf("--") === 0
  );
}

function isUrlEncodedRequest_(e) {
  if (!e) return false;
  var type = e.postData ? String(e.postData.type || "").toLowerCase() : "";
  if (type.indexOf("application/x-www-form-urlencoded") !== -1) return true;
  if ((!e.postData || !e.postData.contents) && e.parameter && Object.keys(e.parameter).length > 0) {
    return true;
  }
  return false;
}

/**
 * Converts a Latin-1 / raw binary string into a signed Java byte array (-128..127)
 * so Utilities.newBlob(bytes, mimeType, fileName) preserves exact image bytes.
 */
function rawStringToSignedBytes_(str) {
  var len = str.length;
  var bytes = new Array(len);
  for (var i = 0; i < len; i++) {
    var code = str.charCodeAt(i) & 0xff;
    bytes[i] = code > 127 ? code - 256 : code;
  }
  return bytes;
}

/**
 * Parses raw `multipart/form-data` from `e.postData.contents` (or `e.postData.getBytes()`),
 * returning `{ fields: { ... }, files: [ { fieldName, fileName, mimeType, blob } ] }`.
 */
function parseMultipartFormData_(e) {
  var fields = {};
  var files = [];

  // Copy any query/parameter values first
  if (e && e.parameter) {
    var pKeys = Object.keys(e.parameter);
    for (var p = 0; p < pKeys.length; p++) {
      fields[pKeys[p]] = String(e.parameter[pKeys[p]] || "");
    }
  }

  var postData = e && e.postData ? e.postData : null;
  if (!postData) return { fields: fields, files: files };

  var contentType = String(postData.type || "");
  var rawContents = "";
  if (typeof postData.getBytes === "function") {
    var rawBytes = postData.getBytes();
    var chars = new Array(rawBytes.length);
    for (var bi = 0; bi < rawBytes.length; bi++) {
      chars[bi] = String.fromCharCode(rawBytes[bi] & 0xff);
    }
    rawContents = chars.join("");
  } else {
    rawContents = String(postData.contents || "");
  }

  if (!rawContents) return { fields: fields, files: files };

  var boundary = "";
  var bMatch = contentType.match(/boundary=(?:"([^"]+)"|([^;\s]+))/i);
  if (bMatch) {
    boundary = bMatch[1] || bMatch[2] || "";
  }
  if (!boundary) {
    var firstLineEnd = rawContents.indexOf("\r\n");
    if (firstLineEnd === -1) firstLineEnd = rawContents.indexOf("\n");
    if (firstLineEnd > 2 && rawContents.indexOf("--") === 0) {
      boundary = rawContents.substring(2, firstLineEnd).trim();
    }
  }
  if (!boundary) return { fields: fields, files: files };

  var delimiter = "--" + boundary;
  var segments = rawContents.split(delimiter);

  for (var i = 1; i < segments.length; i++) {
    var part = segments[i];
    if (!part || part.indexOf("--") === 0) continue;

    // Trim leading CRLF / LF
    if (part.indexOf("\r\n") === 0) {
      part = part.substring(2);
    } else if (part.indexOf("\n") === 0) {
      part = part.substring(1);
    }

    // Separate headers from body
    var headerSepIdx = part.indexOf("\r\n\r\n");
    var sepLen = 4;
    if (headerSepIdx === -1) {
      headerSepIdx = part.indexOf("\n\n");
      sepLen = 2;
    }
    if (headerSepIdx === -1) continue;

    var headerBlock = part.substring(0, headerSepIdx);
    var bodyBlock = part.substring(headerSepIdx + sepLen);

    // Strip trailing CRLF / LF right before the next boundary
    if (bodyBlock.length >= 2 && bodyBlock.substring(bodyBlock.length - 2) === "\r\n") {
      bodyBlock = bodyBlock.substring(0, bodyBlock.length - 2);
    } else if (bodyBlock.length >= 1 && bodyBlock.charAt(bodyBlock.length - 1) === "\n") {
      bodyBlock = bodyBlock.substring(0, bodyBlock.length - 1);
    }

    var nameMatch = headerBlock.match(/name="([^"]+)"/i);
    if (!nameMatch) continue;
    var fieldName = nameMatch[1];

    var fileMatch = headerBlock.match(/filename="([^"]*)"/i);
    if (fileMatch) {
      var fileName = String(fileMatch[1] || "").trim();
      if (fileName && bodyBlock.length > 0) {
        var ctMatch = headerBlock.match(/Content-Type:\s*([^\r\n;]+)/i);
        var mimeType = ctMatch ? String(ctMatch[1]).trim() : "application/octet-stream";
        var fileBytes = rawStringToSignedBytes_(bodyBlock);
        var blob = Utilities.newBlob(fileBytes, mimeType, fileName);
        files.push({
          fieldName: fieldName,
          fileName: fileName,
          mimeType: mimeType,
          blob: blob,
        });
      }
    } else {
      // Decode UTF-8 text safely for normal form fields
      var textVal = bodyBlock;
      try {
        textVal = Utilities.newBlob(rawStringToSignedBytes_(bodyBlock)).getDataAsString("UTF-8");
      } catch (utfErr) {
        textVal = bodyBlock;
      }
      if (fieldName in fields) {
        if (Array.isArray(fields[fieldName])) {
          fields[fieldName].push(textVal);
        } else {
          fields[fieldName] = [fields[fieldName], textVal];
        }
      } else {
        fields[fieldName] = textVal;
      }
    }
  }

  return { fields: fields, files: files };
}

/**
 * Uploads an extracted multipart file blob directly to Google Drive,
 * sets anyone-with-link view sharing, and returns both direct image URL and shareable Drive URL.
 */
function uploadBlobToDrive_(filePart, folderId, category, label) {
  var folder = getTargetFolder_(folderId || DRIVE_FOLDER_ID);
  var safeName =
    String(category || "upload") +
    "_" +
    String(label || "record").replace(/[^\w.-]+/g, "_") +
    "_" +
    Date.now() +
    "_" +
    String(filePart.fileName || "image.jpg");
  var blob = filePart.blob.setName ? filePart.blob.setName(safeName) : filePart.blob;
  var driveFile = folder.createFile(blob);
  try {
    driveFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (shareErr) {
    // Continue even if domain policy restricts sharing change
  }
  var fileId = driveFile.getId();
  var fileUrl = driveFile.getUrl();
  var directUrl = "https://lh3.googleusercontent.com/d/" + fileId;
  return {
    folderId: folder.getId(),
    fileId: fileId,
    fileName: safeName,
    mimeType: filePart.mimeType || "image/jpeg",
    fileUrl: fileUrl,
    directUrl: directUrl,
    fieldName: filePart.fieldName,
  };
}

/**
 * Maps an uploaded image field name to clean sheet URL & shareable Drive link columns.
 */
function applyUploadedDriveLinks_(targetFields, uploadedFiles) {
  var knownMap = {
    elecphoto: { url: "Elec_Photo_URL", link: "Elec_Photo_Drive_Link" },
    pngphoto: { url: "PNG_Photo_URL", link: "PNG_Photo_Drive_Link" },
    waterphoto: { url: "Water_Photo_URL", link: "Water_Photo_Drive_Link" },
    paymentproof: { url: "Payment_Proof_URL", link: "Payment_Proof_Drive_Link" },
    renterphoto: { url: "Renter_Photo_URL", link: "Renter_Photo_Drive_Link" },
    aadhaarfront: { url: "Aadhaar_Front_URL", link: "Aadhaar_Front_Drive_Link" },
    aadhaarback: { url: "Aadhaar_Back_URL", link: "Aadhaar_Back_Drive_Link" },
  };
  for (var i = 0; i < uploadedFiles.length; i++) {
    var up = uploadedFiles[i];
    var norm = normalizeHeaderKey_(up.fieldName);
    var mapping = knownMap[norm];
    if (mapping) {
      targetFields[mapping.url] = up.directUrl;
      targetFields[mapping.link] = up.fileUrl;
    } else {
      targetFields[up.fieldName + "_URL"] = up.directUrl;
      targetFields[up.fieldName + "_Drive_Link"] = up.fileUrl;
    }
  }
}

/* ============================================================================
 * HTTP ENTRY POINTS (doGet & doPost)
 * ========================================================================== */

function doGet(e) {
  try {
    var action = e && e.parameter && e.parameter.action ? String(e.parameter.action) : "";
    if (action === "reset" || action === "initialize_sheets" || action === "reset_and_rebuild_sheet") {
      return jsonOut(
        withScriptLock_(function () {
          return resetAndBuildSpreadsheet_();
        })
      );
    }
    if (action === "get_workspace") {
      return jsonOut({ ok: true, data: getFullWorkspace_() });
    }
    if (action === "check_unique_id") {
      var queryUniqueId = e && e.parameter ? e.parameter.uniqueId : "";
      return jsonOut(checkUniqueIdAvailabilityInSheets_(queryUniqueId));
    }
    if (action === "lookup_aadhaar") {
      var queryAadhaar = e && e.parameter ? (e.parameter.aadhaarNumber || e.parameter.aadhaar || "") : "";
      return jsonOut(lookupRenterByAadhaarInSheets_(queryAadhaar));
    }
    if (action === "list_drive_files" || action === "scan_drive_folder") {
      return jsonOut(
        listDriveFolderFiles_({
          folderId: e && e.parameter ? e.parameter.folderId : DRIVE_FOLDER_ID,
          sinceMs: e && e.parameter ? Number(e.parameter.sinceMs || 0) : 0,
        })
      );
    }
    if (action === "get_admin_panel_data") {
      return jsonOut({ ok: true, data: getAdminPanelData_() });
    }
    if (action === "get_utr_payments") {
      return jsonOut({ ok: true, data: readUtrPayments_() });
    }
    if (action === "get_maintenance_tickets") {
      return jsonOut({ ok: true, data: readMaintenanceTickets_() });
    }
    if (action === "get_contact_settings") {
      return jsonOut({ ok: true, data: readContactSettings_() });
    }
    if (action === "get_land_fd_data") {
      return jsonOut({ ok: true, data: getLandAndFdData_() });
    }
    if (action === "get_land_plots") {
      return jsonOut({ ok: true, data: readLandPlots_() });
    }
    if (action === "get_farming_partners") {
      return jsonOut({ ok: true, data: readFarmingPartners_() });
    }
    if (action === "get_land_allotments") {
      return jsonOut({ ok: true, data: readLandAllotments_() });
    }
    if (action === "get_fd_portfolio") {
      return jsonOut({ ok: true, data: readFdPortfolio_() });
    }
    return jsonOut({
      ok: true,
      service: "KirayaHub Apps Script Backend (Multipart FormData + Pure Row/Column Engine)",
      schemaVersion: CURRENT_SCHEMA_VERSION,
      timestamp: istIsoTimestamp_(),
    });
  } catch (err) {
    return jsonOut({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}

function doPost(e) {
  try {
    // 1. Handle multipart/form-data (FormData with real File blobs — NO JSON, NO Base64)
    if (isMultipartRequest_(e) || isUrlEncodedRequest_(e)) {
      var parsed = isMultipartRequest_(e)
        ? parseMultipartFormData_(e)
        : { fields: e && e.parameter ? e.parameter : {}, files: [] };
      return jsonOut(handleFormDataSubmission_(parsed.fields, parsed.files));
    }

    // 2. Keep read/utility actions (get_workspace, check_unique_id, delete_*, etc.) working
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : "{}";
    var body = JSON.parse(raw);

    // 2a. Forgot Password OTP & Reset Link email delivery (KirayaHub Login Recovery)
    var recoveryMailType = String(body.type || "").trim().toLowerCase();
    if (recoveryMailType === "otp" || recoveryMailType === "link") {
      return jsonOut(handlePasswordRecoveryEmail_(body));
    }

    var action = String(body.action || "");

    if (action === "get_workspace") {
      return jsonOut({ ok: true, data: getFullWorkspace_() });
    }
    if (action === "check_unique_id") {
      return jsonOut(checkUniqueIdAvailabilityInSheets_(body.uniqueId));
    }
    if (action === "lookup_aadhaar") {
      return jsonOut(lookupRenterByAadhaarInSheets_(body.aadhaarNumber || body.aadhaar || ""));
    }
    if (action === "list_drive_files" || action === "scan_drive_folder") {
      return jsonOut(listDriveFolderFiles_(body));
    }
    if (action === "upload_drive_file" || action === "upload_document") {
      return jsonOut(handleDriveUpload_(body));
    }
    if (action === "delete_drive_file" || action === "delete_document") {
      return jsonOut(deleteDriveFilePermanently_(body));
    }
    if (action === "get_admin_panel_data") {
      return jsonOut({ ok: true, data: getAdminPanelData_() });
    }
    if (action === "get_utr_payments") {
      return jsonOut({ ok: true, data: readUtrPayments_() });
    }
    if (action === "get_maintenance_tickets") {
      return jsonOut({ ok: true, data: readMaintenanceTickets_() });
    }
    if (action === "get_contact_settings") {
      return jsonOut({ ok: true, data: readContactSettings_() });
    }
    if (action === "get_land_fd_data") {
      return jsonOut({ ok: true, data: getLandAndFdData_() });
    }
    if (action === "get_land_plots") {
      return jsonOut({ ok: true, data: readLandPlots_() });
    }
    if (action === "get_farming_partners") {
      return jsonOut({ ok: true, data: readFarmingPartners_() });
    }
    if (action === "get_land_allotments") {
      return jsonOut({ ok: true, data: readLandAllotments_() });
    }
    if (action === "get_fd_portfolio") {
      return jsonOut({ ok: true, data: readFdPortfolio_() });
    }

    return jsonOut(
      withScriptLock_(function () {
        return handleWriteActionLocked_(action, body);
      })
    );
  } catch (err) {
    return jsonOut({
      ok: false,
      error: err && err.message ? err.message : String(err),
    });
  }
}

/**
 * Handles FormData (multipart/form-data) submissions for Property, Flat, Renter, and Bills:
 * - Uploads any incoming image file blobs directly to Google Drive (outside script lock).
 * - Acquires LockService.getScriptLock() for atomic sheet writes.
 * - Auto-creates Property, Flat, Renter, or Bills tab if missing.
 * - Saves all form fields + shareable Google Drive link(s) into dedicated columns.
 */
function handleFormDataSubmission_(fields, files) {
  var rawType = String(fields.formType || fields.sheetName || fields.action || "").trim();
  var normType = normalizeHeaderKey_(rawType);
  var folderId = String(fields.folderId || DRIVE_FOLDER_ID).trim();

  var targetTab = "";
  if (normType === "property" || normType === "properties" || normType === "saveproperty" || normType === "addproperty" || normType === "editproperty") {
    targetTab = SHEET_NAMES.PROPERTY;
  } else if (normType === "flat" || normType === "flats" || normType === "saveflat" || normType === "addflat") {
    targetTab = SHEET_NAMES.FLAT;
  } else if (normType === "renter" || normType === "renters" || normType === "addrenter" || normType === "saverenter" || normType === "renterprofile") {
    targetTab = SHEET_NAMES.RENTER;
  } else if (normType === "bill" || normType === "bills" || normType === "savebill") {
    targetTab = SHEET_NAMES.BILLS;
  } else {
    return { ok: false, error: "Unknown formType: " + rawType };
  }

  // Upload all attached file blobs directly to Google Drive BEFORE acquiring sheet lock
  var uploadedFiles = [];
  var labelHint = String(
    fields.flatId || fields.flatName || fields.uniqueId || fields.name || fields.id || targetTab
  );
  for (var i = 0; i < files.length; i++) {
    var up = uploadBlobToDrive_(files[i], folderId, targetTab.toLowerCase(), labelHint);
    uploadedFiles.push(up);
  }

  return withScriptLock_(function () {
    // Log any Drive uploads into DriveUploadsLog
    for (var u = 0; u < uploadedFiles.length; u++) {
      var uf = uploadedFiles[u];
      upsertRowDynamic_(SHEET_NAMES.UPLOADS, "DriveFileId", uf.fileId, {
        Timestamp: istIsoTimestamp_(),
        Category: targetTab.toLowerCase(),
        Label: uf.fieldName + "_" + labelHint,
        FileName: uf.fileName,
        MimeType: uf.mimeType,
        DriveFileId: uf.fileId,
        DriveViewUrl: uf.fileUrl,
        DirectImageUrl: uf.directUrl,
      });
    }

    if (targetTab === SHEET_NAMES.PROPERTY) {
      var propObj = {
        id: String(fields.id || "prop_" + Date.now()),
        name: String(fields.name || "").trim(),
        address: String(fields.address || "").trim(),
        upiId: String(fields.upiId || "").trim(),
        upiDisplayName: String(fields.upiDisplayName == null ? "" : fields.upiDisplayName).trim(),
        ownerPhone: String(fields.ownerPhone || "").trim(),
        createdAt: String(fields.createdAt || istDateString_()),
        createdAtMs: Number(fields.createdAtMs || Date.now()),
      };
      var propFields = propertyToFields_(propObj);
      applyUploadedDriveLinks_(propFields, uploadedFiles);
      upsertRowFixed_(SHEET_NAMES.PROPERTY, "ID", propObj.id, propFields);
      return { ok: true, sheet: SHEET_NAMES.PROPERTY, id: propObj.id, uploadedFiles: uploadedFiles };
    }

    if (targetTab === SHEET_NAMES.FLAT) {
      var candidateFlatId = String(fields.id || "flat_" + Date.now());
      var candidatePropId = String(fields.propertyId || "").trim();
      var candidateFlatName = String(fields.flatName || "").trim();
      if (hasDuplicateFlatNameInProperty_(candidatePropId, candidateFlatName, candidateFlatId)) {
        return {
          ok: false,
          code: "DUPLICATE_FLAT_NAME",
          error: "A flat with this name already exists in this property. Please enter a unique flat name.",
        };
      }
      var flatObj = prepareFlatObject_({
        id: candidateFlatId,
        propertyId: candidatePropId,
        flatName: candidateFlatName,
        rentAmount: Number(fields.rentAmount || 0),
        renterName: String(fields.renterName || "").trim(),
        uniqueId: String(fields.uniqueId || fields.renterId || "").trim(),
        aadhaarNumber: String(fields.aadhaarNumber || ""),
        mobileNumber: String(fields.mobileNumber || "").trim(),
        altMobileNumber: String(fields.altMobileNumber || ""),
        address: String(fields.address || ""),
        rentPaymentMode: normalizeRentPaymentMode_(fields.rentPaymentMode || fields.Rent_Payment_Mode),
        totalFamilyMembers: Number(fields.totalFamilyMembers || 0),
        renterStatus: String(fields.renterStatus || (fields.renterName ? "Active" : "Vacant")),
        joinDate: String(fields.joinDate || ""),
        endDate: String(fields.endDate || ""),
        assignedAtMs: Number(fields.assignedAtMs || 0),
        balanceResetAtMs: Number(fields.balanceResetAtMs || 0),
        electricityMeterNumber: String(fields.electricityMeterNumber || ""),
        electricityFixedRate: Number(fields.electricityFixedRate || 0),
        lastElectricityReading: Number(fields.lastElectricityReading || 0),
        pngNumber: String(fields.pngNumber || ""),
        pngMeterNumber: String(fields.pngMeterNumber || ""),
        pngFixedRate: Number(fields.pngFixedRate || 0),
        lastPngReading: Number(fields.lastPngReading || 0),
        waterNumber: String(fields.waterNumber || ""),
        waterMeterNumber: String(fields.waterMeterNumber || ""),
        waterFixedRate: Number(fields.waterFixedRate || 0),
        lastWaterReading: Number(fields.lastWaterReading || 0),
        lastReadingMonth: String(fields.lastReadingMonth || ""),
        bhk: {
          flatLocation: String(fields.bhkFlatLocation || ""),
          rooms: Number(fields.bhkRooms || 0),
          kitchen: Number(fields.bhkKitchen || 0),
          bathroom: Number(fields.bhkBathroom || 0),
          hall: Number(fields.bhkHall || 0),
        },
        checklist: {
          ceilingFans: Number(fields.checklistCeilingFans || 0),
          ledBulbsTubes: Number(fields.checklistLedBulbs || 0),
          geyserExhaust: Number(fields.checklistGeyserExhaust || 0),
          doorKeysHanded: Number(fields.checklistDoorKeys || 0),
          subMeterSealStatus: String(fields.checklistSubMeterSeal || "Not Applicable"),
          wallPaintAndTaps: String(fields.checklistWallPaintAndTaps || "Fresh / Good Condition"),
          remarks: String(fields.checklistRemarks || ""),
        },
        renterPhotoUrl: String(fields.renterPhotoUrl || ""),
        aadhaarFrontUrl: String(fields.aadhaarFrontUrl || ""),
        aadhaarBackUrl: String(fields.aadhaarBackUrl || ""),
        leaveReason: fields.leaveReason !== undefined ? String(fields.leaveReason || "").trim() : undefined,
      });
      var incomingFlatStatus = String(flatObj.renterStatus || "").trim();
      if (incomingFlatStatus === "Left" || incomingFlatStatus === "Vacant" || !flatObj.renterName) {
        flatObj.shiftText = "";
        flatObj.openingDue = 0;
        flatObj.openingAdvance = 0;
        flatObj.carriedForwardDue = 0;
        flatObj.carriedForwardAdvance = 0;
        flatObj.carriedForwardAmount = 0;
        flatObj.carriedForwardType = "";
      } else {
        if (fields.shiftText !== undefined && String(fields.shiftText).trim() !== "") {
          flatObj.shiftText = String(fields.shiftText).trim();
        }
        if (fields.openingDue !== undefined && String(fields.openingDue).trim() !== "") {
          flatObj.openingDue = asNumber_(fields.openingDue, 0);
        }
        if (fields.openingAdvance !== undefined && String(fields.openingAdvance).trim() !== "") {
          flatObj.openingAdvance = asNumber_(fields.openingAdvance, 0);
        }
        if (fields.carriedForwardDue !== undefined && String(fields.carriedForwardDue).trim() !== "") {
          flatObj.carriedForwardDue = asNumber_(fields.carriedForwardDue, 0);
        }
        if (fields.carriedForwardAdvance !== undefined && String(fields.carriedForwardAdvance).trim() !== "") {
          flatObj.carriedForwardAdvance = asNumber_(fields.carriedForwardAdvance, 0);
        }
        if (fields.carriedForwardAmount !== undefined && String(fields.carriedForwardAmount).trim() !== "") {
          flatObj.carriedForwardAmount = asNumber_(fields.carriedForwardAmount, 0);
        }
        if (fields.carriedForwardType !== undefined && String(fields.carriedForwardType).trim() !== "") {
          flatObj.carriedForwardType = String(fields.carriedForwardType).trim();
        }
        if (fields.shiftedFromFlatId !== undefined && String(fields.shiftedFromFlatId).trim() !== "") {
          flatObj.shiftedFromFlatId = String(fields.shiftedFromFlatId).trim();
        }
        if (fields.shiftedFromFlatName !== undefined && String(fields.shiftedFromFlatName).trim() !== "") {
          flatObj.shiftedFromFlatName = String(fields.shiftedFromFlatName).trim();
        }
        if (fields.shiftedFromPropertyName !== undefined && String(fields.shiftedFromPropertyName).trim() !== "") {
          flatObj.shiftedFromPropertyName = String(fields.shiftedFromPropertyName).trim();
        }
        if (fields.shiftedDate !== undefined && String(fields.shiftedDate).trim() !== "") {
          flatObj.shiftedDate = String(fields.shiftedDate).trim();
        }
      }
      flatObj = preserveFlatMeterReadingsOnSave_(flatObj);
      var flatFields = flatToFields_(flatObj);
      applyUploadedDriveLinks_(flatFields, uploadedFiles);
      upsertRowFixed_(SHEET_NAMES.FLAT, "ID", flatObj.id, flatFields);
      syncFamilyMembersFromFormFields_(flatObj.id, fields);
      return { ok: true, sheet: SHEET_NAMES.FLAT, id: flatObj.id, uploadedFiles: uploadedFiles };
    }

    if (targetTab === SHEET_NAMES.RENTER) {
      var candidateUid = normalizeUniqueId_(fields.uniqueId || fields.renterId || "");
      var formattedIncomingAadhaar = formatAadhaarNumber_(fields.aadhaarNumber || "");
      var isNewRenterAssign = String(fields.isNewAssignment || "") === "true";
      var allowExistingUidFlag =
        String(fields.allowExistingUniqueId || "").toLowerCase() === "true" ||
        String(fields.isReactivation || "").toLowerCase() === "true";
      var isReturningByAadhaar =
        Boolean(candidateUid) &&
        (allowExistingUidFlag ||
          isUniqueIdOwnedByAadhaarInSheets_(candidateUid, formattedIncomingAadhaar));
      var autoGenRequested =
        String(fields.autoGenerateUniqueId || "").toLowerCase() === "true";
      var usedAutoGeneratedUid = false;
      if (isNewRenterAssign && !isReturningByAadhaar && (autoGenRequested || !candidateUid)) {
        candidateUid = generateNextSequentialUniqueIdLocked_();
        usedAutoGeneratedUid = true;
      } else if (
        isNewRenterAssign &&
        candidateUid &&
        !isReturningByAadhaar &&
        isUniqueIdTakenInSheets_(candidateUid)
      ) {
        return {
          ok: false,
          code: "UNIQUE_ID_TAKEN",
          error: "This Unique ID is already taken. Only one account is allowed per lifetime.",
        };
      }
      var rawRentInput =
        fields.rentAmount !== undefined && fields.rentAmount !== ""
          ? fields.rentAmount
          : fields.Rent_Amount;
      var cleanedRentInput =
        rawRentInput !== undefined && rawRentInput !== null
          ? String(rawRentInput).replace(/,/g, "").trim()
          : "";
      var parsedRentAmount = asNumber_(cleanedRentInput, NaN);
      if (isNewRenterAssign && (!isFinite(parsedRentAmount) || parsedRentAmount <= 0)) {
        return {
          ok: false,
          code: "RENT_AMOUNT_REQUIRED",
          error: "Rent Amount is required and must be greater than 0.",
        };
      }
      var rawElecRateInput =
        fields.electricityFixedRate !== undefined && fields.electricityFixedRate !== ""
          ? fields.electricityFixedRate
          : fields.Elec_Rate;
      var cleanedElecRateInput =
        rawElecRateInput !== undefined && rawElecRateInput !== null
          ? String(rawElecRateInput).replace(/,/g, "").trim()
          : "";
      var parsedElecRate = asNumber_(cleanedElecRateInput, NaN);
      if (isNewRenterAssign && (!isFinite(parsedElecRate) || parsedElecRate <= 0)) {
        return {
          ok: false,
          code: "ELEC_RATE_REQUIRED",
          error: "Electricity Rate / Unit is required and must be greater than 0.",
        };
      }
      var resolvedRentAmount =
        isFinite(parsedRentAmount) && parsedRentAmount >= 0 ? parsedRentAmount : 0;

      // If previous tenant was archived during reassignment, save their Left record in Renter sheet
      if (String(fields.archivedRenterName || "").trim()) {
        var archId = String(fields.archivedId || "hist_" + Date.now());
        upsertRowDynamic_(
          SHEET_NAMES.RENTER,
          "ID",
          archId,
          renterHistoryToFields_({
            id: archId,
            uniqueId: String(fields.archivedUniqueId || ""),
            propertyId: String(fields.propertyId || ""),
            propertyName: String(fields.propertyName || ""),
            flatId: String(fields.flatId || ""),
            flatName: String(fields.flatName || ""),
            renterName: String(fields.archivedRenterName || ""),
            status: "Left",
            shiftText: "",
            openingDue: 0,
            openingAdvance: 0,
            due: 0,
            advance: 0,
            remainingBalance: 0,
            mobileNumber: String(fields.archivedMobileNumber || ""),
            altMobileNumber: String(fields.archivedAltMobileNumber || ""),
            aadhaarNumber: String(fields.archivedAadhaarNumber || ""),
            address: String(fields.archivedAddress || ""),
            joinDate: String(fields.archivedJoinDate || ""),
            endDate: String(fields.archivedEndDate || istDateString_()),
            rentPaymentMode: normalizeRentPaymentMode_(fields.archivedRentPaymentMode),
            totalFamilyMembers: Number(fields.archivedTotalFamilyMembers || 1),
            rentAmount: Number(fields.archivedRentAmount || 0),
            renterPhotoUrl: String(fields.archivedRenterPhotoUrl || ""),
            aadhaarFrontUrl: String(fields.archivedAadhaarFrontUrl || ""),
            aadhaarBackUrl: String(fields.archivedAadhaarBackUrl || ""),
            leaveReason: fields.archivedLeaveReason !== undefined ? String(fields.archivedLeaveReason || "").trim() : undefined,
          })
        );
        var archFamList = parseFamilyMembersJson_(fields.archivedFamilyMembersJson || fields.archivedFamilyMembers);
        if (archFamList.length === 0 && fields.flatId) {
          var byFlatArch = readFamilyMembersByFlat_();
          archFamList = byFlatArch[String(fields.flatId)] || [];
        }
        if (archFamList.length > 0) {
          syncRenterHistoryFamilyMembers_(archId, String(fields.archivedUniqueId || ""), archFamList);
        }
      }

      var explicitFieldId = String(fields.id || "").trim();
      var renterRecId = String(
        !usedAutoGeneratedUid && explicitFieldId
          ? explicitFieldId
          : fields.flatId && candidateUid
            ? "hist_" + fields.flatId + "_" + candidateUid
            : "renter_" + Date.now()
      );
      var incomingRenterStatus = String(fields.renterStatus || fields.status || "Active").trim() || "Active";
      var renterRecord = {
        id: renterRecId,
        uniqueId: candidateUid,
        renterId: candidateUid,
        propertyId: String(fields.propertyId || ""),
        propertyName: String(fields.propertyName || ""),
        flatId: String(fields.flatId || ""),
        flatName: String(fields.flatName || ""),
        renterName: String(fields.renterName || "").trim(),
        status: incomingRenterStatus,
        mobileNumber: String(fields.mobileNumber || "").trim(),
        altMobileNumber: String(fields.altMobileNumber || "").trim(),
        aadhaarNumber: formattedIncomingAadhaar,
        address: String(fields.address || "").trim(),
        joinDate: String(fields.joinDate || ""),
        endDate: String(fields.endDate || ""),
        rentPaymentMode: normalizeRentPaymentMode_(fields.rentPaymentMode || fields.Rent_Payment_Mode),
        totalFamilyMembers: Number(fields.totalFamilyMembers || 1),
        rentAmount: resolvedRentAmount,
        electricityFixedRate: asNumber_(fields.electricityFixedRate, 0),
        pngFixedRate: asNumber_(fields.pngFixedRate, 0),
        waterFixedRate: asNumber_(fields.waterFixedRate, 0),
        electricityMeterNumber: String(fields.electricityMeterNumber || ""),
        pngMeterNumber: String(fields.pngMeterNumber || ""),
        waterMeterNumber: String(fields.waterMeterNumber || ""),
        renterPhotoUrl: String(fields.renterPhotoUrl || ""),
        aadhaarFrontUrl: String(fields.aadhaarFrontUrl || ""),
        aadhaarBackUrl: String(fields.aadhaarBackUrl || ""),
      };
      var extractedRenterFam = extractFamilyMembersFromFormFields_(fields.flatId || "", fields);
      if (extractedRenterFam !== null) {
        renterRecord.familyMembers = extractedRenterFam;
      } else if (incomingRenterStatus === "Left" && fields.flatId) {
        var existingByFlatLeft = readFamilyMembersByFlat_();
        if (existingByFlatLeft[String(fields.flatId)] && existingByFlatLeft[String(fields.flatId)].length > 0) {
          renterRecord.familyMembers = existingByFlatLeft[String(fields.flatId)];
        }
      }
      if (fields.leaveReason !== undefined) {
        renterRecord.leaveReason = String(fields.leaveReason || "").trim();
      }
      if (incomingRenterStatus === "Left") {
        renterRecord.shiftText = "";
        renterRecord.openingDue = 0;
        renterRecord.openingAdvance = 0;
        renterRecord.due = 0;
        renterRecord.advance = 0;
        renterRecord.remainingBalance = 0;
        renterRecord.carriedForwardDue = 0;
        renterRecord.carriedForwardAdvance = 0;
        renterRecord.carriedForwardAmount = 0;
        renterRecord.carriedForwardType = "";
      } else if (isNewRenterAssign) {
        renterRecord.status = "Active";
        renterRecord.shiftText = "";
        renterRecord.openingDue = 0;
        renterRecord.openingAdvance = 0;
        renterRecord.due = 0;
        renterRecord.advance = 0;
        renterRecord.carriedForwardDue = 0;
        renterRecord.carriedForwardAdvance = 0;
        renterRecord.carriedForwardAmount = 0;
        renterRecord.carriedForwardType = "";
      } else {
        if (fields.shiftText !== undefined && String(fields.shiftText).trim() !== "") {
          renterRecord.shiftText = String(fields.shiftText).trim();
        }
        if (fields.openingDue !== undefined && String(fields.openingDue).trim() !== "") {
          renterRecord.openingDue = asNumber_(fields.openingDue, 0);
        }
        if (fields.openingAdvance !== undefined && String(fields.openingAdvance).trim() !== "") {
          renterRecord.openingAdvance = asNumber_(fields.openingAdvance, 0);
        }
        if (fields.carriedForwardDue !== undefined && String(fields.carriedForwardDue).trim() !== "") {
          renterRecord.carriedForwardDue = asNumber_(fields.carriedForwardDue, 0);
        }
        if (fields.carriedForwardAdvance !== undefined && String(fields.carriedForwardAdvance).trim() !== "") {
          renterRecord.carriedForwardAdvance = asNumber_(fields.carriedForwardAdvance, 0);
        }
        if (fields.carriedForwardAmount !== undefined && String(fields.carriedForwardAmount).trim() !== "") {
          renterRecord.carriedForwardAmount = asNumber_(fields.carriedForwardAmount, 0);
        }
        if (fields.carriedForwardType !== undefined && String(fields.carriedForwardType).trim() !== "") {
          renterRecord.carriedForwardType = String(fields.carriedForwardType).trim();
        }
        if (fields.shiftedFromFlatId !== undefined && String(fields.shiftedFromFlatId).trim() !== "") {
          renterRecord.shiftedFromFlatId = String(fields.shiftedFromFlatId).trim();
        }
        if (fields.shiftedFromFlatName !== undefined && String(fields.shiftedFromFlatName).trim() !== "") {
          renterRecord.shiftedFromFlatName = String(fields.shiftedFromFlatName).trim();
        }
        if (fields.shiftedFromPropertyName !== undefined && String(fields.shiftedFromPropertyName).trim() !== "") {
          renterRecord.shiftedFromPropertyName = String(fields.shiftedFromPropertyName).trim();
        }
        if (fields.shiftedToFlatId !== undefined && String(fields.shiftedToFlatId).trim() !== "") {
          renterRecord.shiftedToFlatId = String(fields.shiftedToFlatId).trim();
        }
        if (fields.shiftedToFlatName !== undefined && String(fields.shiftedToFlatName).trim() !== "") {
          renterRecord.shiftedToFlatName = String(fields.shiftedToFlatName).trim();
        }
        if (fields.shiftedToPropertyName !== undefined && String(fields.shiftedToPropertyName).trim() !== "") {
          renterRecord.shiftedToPropertyName = String(fields.shiftedToPropertyName).trim();
        }
        if (fields.shiftedDate !== undefined && String(fields.shiftedDate).trim() !== "") {
          renterRecord.shiftedDate = String(fields.shiftedDate).trim();
        }
      }

      var renterFields = renterHistoryToFields_(renterRecord);
      applyUploadedDriveLinks_(renterFields, uploadedFiles);
      upsertRowFixed_(SHEET_NAMES.RENTER, "ID", renterRecId, renterFields);
      if (Array.isArray(renterRecord.familyMembers)) {
        syncRenterHistoryFamilyMembers_(renterRecId, candidateUid, renterRecord.familyMembers);
      }

      // Keep the assigned Flat row & UsedUniqueIDs registry in sync unless historyOnly=true
      if (fields.flatId && String(fields.historyOnly || "") !== "true") {
        var flatUpdateFields = {
          ID: String(fields.flatId),
          Property_ID: String(fields.propertyId || ""),
          Flat_Name: String(fields.flatName || ""),
          Renter_Name: renterRecord.renterName,
          "Unique ID": candidateUid,
          Aadhaar_Number: renterRecord.aadhaarNumber,
          Mobile_Number: renterRecord.mobileNumber,
          Alt_Mobile: renterRecord.altMobileNumber,
          Address: renterRecord.address,
          Rent_Payment_Mode: renterRecord.rentPaymentMode,
          Total_Family_Members: renterRecord.totalFamilyMembers,
          Renter_Status: renterRecord.status,
          Leave_Reason: renterRecord.leaveReason !== undefined ? renterRecord.leaveReason : undefined,
          Join_Date: renterRecord.joinDate,
          End_Date: renterRecord.endDate,
          Updated_At: istIsoTimestamp_(),
        };
        if (isNewRenterAssign) {
          flatUpdateFields.Assigned_At_Ms = Date.now();
          flatUpdateFields.Shift_Text = "";
          flatUpdateFields.Opening_Due = 0;
          flatUpdateFields.Opening_Advance = 0;
          flatUpdateFields.Carried_Forward_Due = 0;
          flatUpdateFields.Carried_Forward_Advance = 0;
          flatUpdateFields.Carried_Forward_Amount = 0;
          flatUpdateFields.Carried_Forward_Type = "";
        } else if (renterRecord.status === "Left") {
          flatUpdateFields.Balance_Reset_At_Ms = Date.now();
          flatUpdateFields.Shift_Text = "";
          flatUpdateFields.Opening_Due = 0;
          flatUpdateFields.Opening_Advance = 0;
          flatUpdateFields.Carried_Forward_Due = 0;
          flatUpdateFields.Carried_Forward_Advance = 0;
          flatUpdateFields.Carried_Forward_Amount = 0;
          flatUpdateFields.Carried_Forward_Type = "";
        } else {
          if (renterRecord.shiftText !== undefined) flatUpdateFields.Shift_Text = renterRecord.shiftText;
          if (renterRecord.openingDue !== undefined) flatUpdateFields.Opening_Due = renterRecord.openingDue;
          if (renterRecord.openingAdvance !== undefined) flatUpdateFields.Opening_Advance = renterRecord.openingAdvance;
        }
        if (isNewRenterAssign || cleanedRentInput !== "") {
          flatUpdateFields.Rent_Amount = resolvedRentAmount;
        }
        if (fields.electricityFixedRate !== undefined && String(fields.electricityFixedRate).trim() !== "") {
          flatUpdateFields.Elec_Rate = asNumber_(fields.electricityFixedRate, 0);
        }
        if (fields.pngFixedRate !== undefined && String(fields.pngFixedRate).trim() !== "") {
          flatUpdateFields.PNG_Rate = asNumber_(fields.pngFixedRate, 0);
        }
        if (fields.waterFixedRate !== undefined && String(fields.waterFixedRate).trim() !== "") {
          flatUpdateFields.Water_Rate = asNumber_(fields.waterFixedRate, 0);
        }
        if (renterRecord.renterPhotoUrl) flatUpdateFields.Renter_Photo_URL = renterRecord.renterPhotoUrl;
        if (renterRecord.aadhaarFrontUrl) flatUpdateFields.Aadhaar_Front_URL = renterRecord.aadhaarFrontUrl;
        if (renterRecord.aadhaarBackUrl) flatUpdateFields.Aadhaar_Back_URL = renterRecord.aadhaarBackUrl;
        applyUploadedDriveLinks_(flatUpdateFields, uploadedFiles);
        upsertRowDynamic_(SHEET_NAMES.FLAT, "ID", String(fields.flatId), flatUpdateFields);
        syncFamilyMembersFromFormFields_(String(fields.flatId), fields);
      }

      if (candidateUid && renterRecord.renterName) {
        recordUsedUniqueId_(candidateUid, renterRecord, renterRecord.propertyName);
      }
      if (
        candidateUid &&
        String(fields.syncAadhaarByUniqueId || "").toLowerCase() === "true" &&
        String(fields.historyOnly || "").toLowerCase() !== "true"
      ) {
        syncAadhaarAcrossSheetsForUniqueId_(
          candidateUid,
          formattedIncomingAadhaar,
          renterRecord.renterName,
          renterRecord.propertyName,
          renterRecord.flatName
        );
      }

      return {
        ok: true,
        sheet: SHEET_NAMES.RENTER,
        id: renterRecId,
        uniqueId: candidateUid,
        uploadedFiles: uploadedFiles,
      };
    }

    // targetTab === SHEET_NAMES.BILLS
    var billId = String(fields.id || "bill_" + Date.now());
    var isExplicitEdit =
      String(fields.allowEdit || fields.isEdit || "").toLowerCase() === "true";
    if (!isExplicitEdit && isBillIdAlreadySaved_(billId)) {
      return {
        ok: false,
        code: "BILL_LOCKED",
        error: "Saved receipts and bills are permanently locked and cannot be modified.",
      };
    }

    if (isExplicitEdit) {
      var directEditFields = extractBillColumnFieldsFromForm_(fields);
      applyUploadedDriveLinks_(directEditFields, uploadedFiles);
      var directRes = updateExistingBillRowDirect_(billId, directEditFields, null);
      if (String(fields.installmentsChanged || "").toLowerCase() === "true" || fields.installment_count !== undefined) {
        syncInstallmentsFromFormFields_(billId, String(fields.flatId || ""), fields);
      }
      return {
        ok: true,
        sheet: SHEET_NAMES.BILLS,
        id: billId,
        mode: directRes.mode || "direct_row_update",
        rowIndex: directRes.rowIndex || -1,
        updatedColumns: directRes.updatedColumns || [],
        uploadedFiles: uploadedFiles,
      };
    }

    var billObj = {
      id: billId,
      propertyId: String(fields.propertyId || ""),
      propertyName: String(fields.propertyName || ""),
      flatId: String(fields.flatId || ""),
      flatName: String(fields.flatName || ""),
      renterId: String(fields.renterId || fields.uniqueId || ""),
      renterName: String(fields.renterName || ""),
      billingMonth: String(fields.billingMonth || ""),
      billingMonthKey: String(fields.billingMonthKey || ""),
      billingDate: String(fields.billingDate || ""),
      baseRent: Number(fields.baseRent || 0),
      electricity: {
        prevReading: Number(fields.elecPrev || 0),
        currentReading: Number(fields.elecCurr || 0),
        units: Number(fields.elecUnits || 0),
        ratePerUnit: Number(fields.elecRate || 0),
        additionalCharge: Number(fields.elecAdd || 0),
        charge: Number(fields.elecCharge || 0),
        photoUrl: String(fields.elecPhotoUrl || ""),
        driveLink: String(fields.elecPhotoDriveLink || fields.elecPhotoUrl || ""),
      },
      pngGas: {
        prevReading: Number(fields.pngPrev || 0),
        currentReading: Number(fields.pngCurr || 0),
        units: Number(fields.pngUnits || 0),
        ratePerUnit: Number(fields.pngRate || 0),
        additionalCharge: Number(fields.pngAdd || 0),
        charge: Number(fields.pngCharge || 0),
        photoUrl: String(fields.pngPhotoUrl || ""),
        driveLink: String(fields.pngPhotoDriveLink || fields.pngPhotoUrl || ""),
      },
      water: {
        prevReading: Number(fields.waterPrev || 0),
        currentReading: Number(fields.waterCurr || 0),
        units: Number(fields.waterUnits || 0),
        ratePerUnit: Number(fields.waterRate || 0),
        additionalCharge: Number(fields.waterAdd || 0),
        charge: Number(fields.waterCharge || 0),
        photoUrl: String(fields.waterPhotoUrl || ""),
        driveLink: String(fields.waterPhotoDriveLink || fields.waterPhotoUrl || ""),
      },
      paymentProofUrl: String(fields.paymentProofUrl || ""),
      paymentProofDriveLink: String(fields.paymentProofDriveLink || fields.paymentProofUrl || ""),
      customChargeName: String(fields.customChargeName || ""),
      customChargeType: String(fields.customChargeType || "add"),
      customChargeAmount: Number(fields.customChargeAmount || 0),
      lateFeeAmount: Number(fields.lateFeeAmount || 0),
      netAdditional: Number(fields.netAdditional || 0),
      carryForwardType: String(fields.carryForwardType || "pending_due"),
      carryForwardAmount: Number(fields.carryForwardAmount || 0),
      grandTotalBilled: Number(fields.grandTotalBilled || 0),
      totalAmountPaid: Number(fields.totalAmountPaid || 0),
      closingBalance: Number(fields.closingBalance || 0),
      status: String(fields.status || (Number(fields.closingBalance || 0) > 0 ? "Due" : "Paid")),
      paymentMode: String(fields.paymentMode || "UPI"),
      paymentDate: String(fields.paymentDate || ""),
      notes: String(fields.notes || ""),
      upiId: String(fields.upiId || ""),
      upiDisplayName: String(fields.upiDisplayName || ""),
      ownerPhone: String(fields.ownerPhone || ""),
      createdAtMs: Number(fields.createdAtMs || Date.now()),
      electricityFixedRate:
        fields.electricityFixedRate !== undefined && fields.electricityFixedRate !== ""
          ? Number(fields.electricityFixedRate || 0)
          : Number(fields.elecRate || 0),
      pngFixedRate:
        fields.pngFixedRate !== undefined && fields.pngFixedRate !== ""
          ? Number(fields.pngFixedRate || 0)
          : Number(fields.pngRate || 0),
      waterFixedRate:
        fields.waterFixedRate !== undefined && fields.waterFixedRate !== ""
          ? Number(fields.waterFixedRate || 0)
          : Number(fields.waterRate || 0),
      locked: true,
    };

    var billFields = billToFields_(billObj);
    applyUploadedDriveLinks_(billFields, uploadedFiles);
    upsertRowFixed_(SHEET_NAMES.BILLS, "ID", billId, billFields);

    syncInstallmentsFromFormFields_(billId, billObj.flatId, fields);

    // Only sync flat's latest meter readings for brand-new monthly bills
    if (billObj.flatId) {
      updateFlatLastReadings_(billObj.flatId, {
        elec: billObj.electricity.currentReading,
        png: billObj.pngGas.currentReading,
        water: billObj.water.currentReading,
        month: billObj.billingMonth,
      });
    }

    return { ok: true, sheet: SHEET_NAMES.BILLS, id: billId, uploadedFiles: uploadedFiles };
  });
}

function extractBillColumnFieldsFromForm_(fields) {
  var out = {};
  if (!fields || typeof fields !== "object") return out;
  var formToSheetCol = {
    propertyId: "Property_ID",
    propertyName: "Property_Name",
    flatId: "Flat_ID",
    flatName: "Flat_Name",
    renterId: "Unique ID",
    uniqueId: "Unique ID",
    renterName: "Renter_Name",
    billingMonth: "Billing_Month",
    billingMonthKey: "Month_Key",
    billingDate: "Billing_Date",
    baseRent: "Base_Rent",
    elecPrev: "Elec_Prev_Reading",
    elecCurr: "Elec_Current_Reading",
    elecUnits: "Elec_Units",
    elecRate: "Elec_Rate",
    elecAdd: "Elec_Additional",
    elecCharge: "Elec_Charge",
    elecPhotoUrl: "Elec_Photo_URL",
    elecPhotoDriveLink: "Elec_Photo_Drive_Link",
    pngPrev: "PNG_Prev_Reading",
    pngCurr: "PNG_Current_Reading",
    pngUnits: "PNG_Units",
    pngRate: "PNG_Rate",
    pngAdd: "PNG_Additional",
    pngCharge: "PNG_Charge",
    pngPhotoUrl: "PNG_Photo_URL",
    pngPhotoDriveLink: "PNG_Photo_Drive_Link",
    waterPrev: "Water_Prev_Reading",
    waterCurr: "Water_Current_Reading",
    waterUnits: "Water_Units",
    waterRate: "Water_Rate",
    waterAdd: "Water_Additional",
    waterCharge: "Water_Charge",
    waterPhotoUrl: "Water_Photo_URL",
    waterPhotoDriveLink: "Water_Photo_Drive_Link",
    customChargeName: "Custom_Charge_Name",
    customChargeType: "Custom_Charge_Type",
    customChargeAmount: "Custom_Charge_Amount",
    lateFeeAmount: "Late_Fee_Amount",
    netAdditional: "Net_Additional",
    carryForwardType: "Carry_Forward_Type",
    carryForwardAmount: "Carry_Forward_Amount",
    grandTotalBilled: "Grand_Total",
    totalAmountPaid: "Amount_Paid",
    closingBalance: "Closing_Balance",
    status: "Status",
    paymentMode: "Payment_Mode",
    paymentDate: "Payment_Date",
    paymentProofUrl: "Payment_Proof_URL",
    paymentProofDriveLink: "Payment_Proof_Drive_Link",
    notes: "Notes",
    upiId: "UPI_ID",
    upiDisplayName: "UPI_Display_Name",
    ownerPhone: "Owner_Phone",
    createdAtMs: "Created_At_Ms",
    electricityFixedRate: "electricityFixedRate",
    pngFixedRate: "pngFixedRate",
    waterFixedRate: "waterFixedRate",
  };
  var numericCols = {
    Base_Rent: 1,
    Elec_Prev_Reading: 1,
    Elec_Current_Reading: 1,
    Elec_Units: 1,
    Elec_Rate: 1,
    Elec_Additional: 1,
    Elec_Charge: 1,
    PNG_Prev_Reading: 1,
    PNG_Current_Reading: 1,
    PNG_Units: 1,
    PNG_Rate: 1,
    PNG_Additional: 1,
    PNG_Charge: 1,
    Water_Prev_Reading: 1,
    Water_Current_Reading: 1,
    Water_Units: 1,
    Water_Rate: 1,
    Water_Additional: 1,
    Water_Charge: 1,
    Custom_Charge_Amount: 1,
    Late_Fee_Amount: 1,
    Net_Additional: 1,
    Carry_Forward_Amount: 1,
    Grand_Total: 1,
    Amount_Paid: 1,
    Closing_Balance: 1,
    Created_At_Ms: 1,
    electricityFixedRate: 1,
    pngFixedRate: 1,
    waterFixedRate: 1,
  };
  var allowedCols = {};
  var billHeaders = SHEET_HEADERS.Bills;
  for (var h = 0; h < billHeaders.length; h++) {
    allowedCols[normalizeHeaderKey_(billHeaders[h])] = billHeaders[h];
  }
  var keys = Object.keys(fields);
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    if (isForbiddenColumnName_(k)) continue;
    var mapped = formToSheetCol[k] || allowedCols[normalizeHeaderKey_(k)] || "";
    if (!mapped || mapped === "ID" || mapped === "Locked" || mapped === "Updated_At") continue;
    var rawVal = fields[k];
    if (rawVal === undefined || rawVal === null) continue;
    if (numericCols[mapped]) {
      var n = Number(rawVal);
      out[mapped] = isNaN(n) ? 0 : n;
    } else {
      out[mapped] = sanitizeCellValue_(rawVal);
    }
  }
  return out;
}

function parseFamilyMembersJson_(raw) {
  if (Array.isArray(raw)) {
    return raw
      .filter(function (m) {
        return m && typeof m === "object" && String(m.name || "").trim() !== "";
      })
      .map(function (m, idx) {
        return {
          id: String(m.id || "fm_hist_" + idx).trim(),
          name: String(m.name || "").trim(),
          relation: String(m.relation || "Family").trim() || "Family",
          age: String(m.age || "").trim(),
          mobile: String(m.mobile || "").trim(),
          aadhaar: String(m.aadhaar || "").trim(),
        };
      });
  }
  var s = String(raw || "").trim();
  if (!s) return [];
  try {
    var parsed = JSON.parse(s);
    return Array.isArray(parsed) ? parseFamilyMembersJson_(parsed) : [];
  } catch (_err) {
    return [];
  }
}

function serializeFamilyMembersJson_(members) {
  var clean = parseFamilyMembersJson_(members);
  try {
    return JSON.stringify(clean);
  } catch (_err) {
    return "[]";
  }
}

function extractFamilyMembersFromFormFields_(flatId, fields) {
  if (!fields || typeof fields !== "object") return null;
  if (fields.familyMembersJson !== undefined && String(fields.familyMembersJson).trim() !== "") {
    return parseFamilyMembersJson_(fields.familyMembersJson);
  }
  if (fields.familyMembers !== undefined && String(fields.familyMembers).trim() !== "") {
    return parseFamilyMembersJson_(fields.familyMembers);
  }
  if (
    fields.family_count === undefined ||
    fields.family_count === null ||
    String(fields.family_count).trim() === ""
  ) {
    return null;
  }
  var count = Math.max(0, Number(fields.family_count) || 0);
  var members = [];
  for (var i = 0; i < count; i++) {
    var name = String(fields["family_" + i + "_name"] || "").trim();
    if (!name) continue;
    members.push({
      id: String(fields["family_" + i + "_id"] || "fm_" + flatId + "_" + i),
      name: name,
      relation: String(fields["family_" + i + "_relation"] || "Family"),
      age: String(fields["family_" + i + "_age"] || ""),
      mobile: String(fields["family_" + i + "_mobile"] || ""),
      aadhaar: String(fields["family_" + i + "_aadhaar"] || ""),
    });
  }
  return members;
}

function syncFamilyMembersFromFormFields_(flatId, fields) {
  var members = extractFamilyMembersFromFormFields_(flatId, fields);
  if (members === null) return;
  syncFamilyMembers_(flatId, members);
}

function syncInstallmentsFromFormFields_(billId, flatId, fields) {
  var count = Number(fields.installment_count || 0);
  if (fields.installment_count === undefined) return;
  var list = [];
  for (var i = 0; i < count; i++) {
    list.push({
      id: String(fields["installment_" + i + "_id"] || "inst_" + billId + "_" + i),
      amount: Number(fields["installment_" + i + "_amount"] || 0),
      mode: String(fields["installment_" + i + "_mode"] || "UPI"),
      date: String(fields["installment_" + i + "_date"] || ""),
      note: String(fields["installment_" + i + "_note"] || ""),
    });
  }
  syncBillInstallments_(billId, flatId, list);
}

/* ============================================================================
 * EXISTING ACTION ROUTER (DELETES, EXPENSES, MESSAGES, SHIFT, RESET)
 * ========================================================================== */

function handleWriteActionLocked_(action, body) {
  switch (action) {
    case "initialize_sheets":
    case "reset_all_sheets":
    case "reset_and_rebuild_sheet": {
      var resetRes = resetAndBuildSpreadsheet_();
      resetRes.data = getFullWorkspace_();
      return resetRes;
    }

    case "add_property":
    case "edit_property":
    case "save_property": {
      if (!body.property || typeof body.property !== "object") {
        return { ok: false, error: "Missing property payload." };
      }
      var propObj = body.property;
      if (!propObj.id) propObj.id = "prop_" + Date.now();
      upsertRowDynamic_(SHEET_NAMES.PROPERTY, "ID", propObj.id, propertyToFields_(propObj));
      return { ok: true, id: String(propObj.id) };
    }

    case "add_renter": {
      if (!body.flat || typeof body.flat !== "object") {
        return { ok: false, error: "Missing flat/renter payload." };
      }
      var candidateUniqueId = normalizeUniqueId_(
        body.uniqueId || body.flat.uniqueId || body.flat.renterId
      );
      var addRenterAadhaar = formatAadhaarNumber_(body.flat.aadhaarNumber || body.aadhaarNumber || "");
      var allowReturning =
        Boolean(candidateUniqueId) &&
        (body.allowExistingUniqueId === true ||
          body.isReactivation === true ||
          isUniqueIdOwnedByAadhaarInSheets_(candidateUniqueId, addRenterAadhaar));
      if (!allowReturning && (body.autoGenerateUniqueId === true || !candidateUniqueId)) {
        candidateUniqueId = generateNextSequentialUniqueIdLocked_();
      } else if (!candidateUniqueId) {
        return {
          ok: false,
          code: "UNIQUE_ID_REQUIRED",
          error: "Unique ID is required to create a renter.",
        };
      } else if (!allowReturning && isUniqueIdTakenInSheets_(candidateUniqueId)) {
        return {
          ok: false,
          code: "UNIQUE_ID_TAKEN",
          available: false,
          taken: true,
          uniqueId: candidateUniqueId,
          error: "This Unique ID is already taken. Only one account is allowed per lifetime.",
        };
      }
      if (body.archivedHistory && typeof body.archivedHistory === "object") {
        var arch = body.archivedHistory;
        if (!arch.id) arch.id = "hist_" + Date.now();
        if (!arch.status) arch.status = "Left";
        if (arch.status === "Left") {
          arch.shiftText = "";
          arch.openingDue = 0;
          arch.openingAdvance = 0;
          arch.due = 0;
          arch.advance = 0;
          arch.remainingBalance = 0;
        }
        upsertRowDynamic_(SHEET_NAMES.RENTER, "ID", arch.id, renterHistoryToFields_(arch));
      }
      var renterFlat = prepareFlatObject_(body.flat);
      if (!(Number(renterFlat.rentAmount) > 0)) {
        return {
          ok: false,
          code: "RENT_AMOUNT_REQUIRED",
          error: "Rent Amount is required and must be greater than 0.",
        };
      }
      renterFlat.uniqueId = candidateUniqueId;
      renterFlat.renterId = candidateUniqueId;
      renterFlat.aadhaarNumber = addRenterAadhaar;
      renterFlat.renterStatus = "Active";
      renterFlat.shiftText = "";
      renterFlat.openingDue = 0;
      renterFlat.openingAdvance = 0;
      renterFlat.carriedForwardDue = 0;
      renterFlat.carriedForwardAdvance = 0;
      renterFlat.carriedForwardAmount = 0;
      renterFlat.carriedForwardType = "";
      if (body.propertyName && !renterFlat.propertyName) {
        renterFlat.propertyName = String(body.propertyName);
      }
      renterFlat = preserveFlatMeterReadingsOnSave_(renterFlat);
      var explicitAddHistId = String(body.activeHistoryId || body.historyRecordId || (body.flat && body.flat.activeHistoryId) || "").trim();
      saveFlatBundle_(renterFlat, explicitAddHistId);
      recordUsedUniqueId_(candidateUniqueId, renterFlat, renterFlat.propertyName || "");
      if (addRenterAadhaar && !allowReturning) {
        syncAadhaarAcrossSheetsForUniqueId_(
          candidateUniqueId,
          addRenterAadhaar,
          renterFlat.renterName || "",
          renterFlat.propertyName || "",
          renterFlat.flatName || ""
        );
      }
      return {
        ok: true,
        id: renterFlat.id,
        uniqueId: candidateUniqueId,
        available: false,
        taken: true,
        savedToSheets: true,
      };
    }

    case "add_flat":
    case "save_flat": {
      if (body.archivedHistory && typeof body.archivedHistory === "object") {
        var archivedRec = body.archivedHistory;
        if (!archivedRec.id) archivedRec.id = "hist_" + Date.now();
        upsertRowDynamic_(SHEET_NAMES.RENTER, "ID", archivedRec.id, renterHistoryToFields_(archivedRec));
      }
      if (body.flat && typeof body.flat === "object") {
        var flatObj = prepareFlatObject_(body.flat);
        if (hasDuplicateFlatNameInProperty_(flatObj.propertyId, flatObj.flatName, flatObj.id)) {
          return {
            ok: false,
            code: "DUPLICATE_FLAT_NAME",
            error: "A flat with this name already exists in this property. Please enter a unique flat name.",
          };
        }
        flatObj = preserveFlatMeterReadingsOnSave_(flatObj);
        if (body.propertyName && !flatObj.propertyName) {
          flatObj.propertyName = String(body.propertyName);
        }
        var explicitSaveHistId = String(body.activeHistoryId || body.historyRecordId || (body.flat && body.flat.activeHistoryId) || "").trim();
        saveFlatBundle_(flatObj, explicitSaveHistId);
        var flatUid = normalizeUniqueId_(flatObj.uniqueId || flatObj.renterId);
        if (flatUid && String(flatObj.renterName || "").trim()) {
          flatObj.aadhaarNumber = formatAadhaarNumber_(flatObj.aadhaarNumber || "");
          recordUsedUniqueId_(flatUid, flatObj, flatObj.propertyName || "");
        }
      }
      if (body.property && typeof body.property === "object") {
        var pObj = body.property;
        if (!pObj.id) pObj.id = "prop_" + Date.now();
        upsertRowDynamic_(SHEET_NAMES.PROPERTY, "ID", pObj.id, propertyToFields_(pObj));
      }
      return { ok: true };
    }

    case "shift_flat": {
      var srcId = String(
        body.sourceFlatId || (body.sourceFlat && body.sourceFlat.id) || ""
      ).trim();
      var dstId = String(
        body.targetFlatId || (body.targetFlat && body.targetFlat.id) || ""
      ).trim();
      if (srcId && dstId) {
        return shiftFlatTenantById_(srcId, dstId, body);
      }
      return { ok: false, error: "Missing source/target flat details for shift." };
    }

    case "save_bill": {
      var hasBillObj = Boolean(body.bill && typeof body.bill === "object");
      var hasChangedMap = Boolean(body.changedFields && typeof body.changedFields === "object");
      var billObj = hasBillObj ? body.bill : {};
      var targetBillId = String(body.billId || body.id || billObj.id || "").trim();
      var allowBillEdit =
        body.allowEdit === true ||
        body.isEdit === true ||
        body.directRowUpdate === true ||
        String(body.allowEdit || body.isEdit || "").toLowerCase() === "true";
      if (!targetBillId) {
        if (allowBillEdit) {
          return { ok: false, error: "Missing bill ID for edit." };
        }
        targetBillId = "bill_" + Date.now();
      }
      if (!hasBillObj && !hasChangedMap) {
        return { ok: false, error: "Missing bill payload." };
      }
      billObj.id = targetBillId;
      if (!allowBillEdit && isBillIdAlreadySaved_(targetBillId)) {
        return {
          ok: false,
          code: "BILL_LOCKED",
          error: "Saved receipts and bills are permanently locked and cannot be modified.",
        };
      }
      if (allowBillEdit) {
        var patchMap = hasChangedMap ? body.changedFields : billToFields_(billObj);
        var changedCols = Array.isArray(body.changedColumns) ? body.changedColumns : null;
        var editRes = updateExistingBillRowDirect_(targetBillId, patchMap, changedCols, hasBillObj ? billObj : null);
        if (body.installmentsChanged === true) {
          syncBillInstallments_(
            targetBillId,
            String(body.flatId || billObj.flatId || ""),
            Array.isArray(body.installments) ? body.installments : (Array.isArray(billObj.installments) ? billObj.installments : [])
          );
        } else if (body.installmentsChanged === undefined && hasBillObj && Array.isArray(billObj.installments)) {
          syncBillInstallments_(targetBillId, String(billObj.flatId || ""), billObj.installments);
        }
        return {
          ok: true,
          id: targetBillId,
          mode: editRes.mode || "direct_row_update",
          rowIndex: editRes.rowIndex || -1,
          updatedColumns: editRes.updatedColumns || [],
        };
      }
      billObj.locked = true;
      upsertRowFixed_(SHEET_NAMES.BILLS, "ID", targetBillId, billToFields_(billObj));
      syncBillInstallments_(targetBillId, billObj.flatId || "", billObj.installments || []);
      if (body.flat && typeof body.flat === "object") {
        saveFlatBundle_(preserveFlatMeterReadingsOnSave_(prepareFlatObject_(body.flat)));
      } else if (body.updatedReadings && billObj.flatId) {
        updateFlatLastReadings_(billObj.flatId, body.updatedReadings);
      }
      return { ok: true, id: targetBillId };
    }

    case "delete_bill": {
      if (!body.billId) return { ok: false, error: "Missing billId." };
      deleteRowsByColumnValue_(SHEET_NAMES.BILLS, "ID", String(body.billId));
      deleteRowsByColumnValue_(SHEET_NAMES.BILL_INSTALLMENTS, "Bill_ID", String(body.billId));
      return { ok: true };
    }

    case "delete_property": {
      if (!body.propertyId) return { ok: false, error: "Missing propertyId." };
      var propCleanup = cascadeDeleteProperty_(String(body.propertyId), body);
      return { ok: true, cleanup: propCleanup };
    }

    case "delete_flat": {
      if (!body.flatId) return { ok: false, error: "Missing flatId." };
      var flatCleanup = cascadeDeleteFlat_(String(body.flatId), body);
      return { ok: true, cleanup: flatCleanup };
    }

    case "delete_renter_history": {
      var delRecId = String(body.recordId || body.id || "").trim();
      var delFlatId = String(body.flatId || "").trim();
      var delUidRaw = String(body.uniqueId || body.renterId || "").trim();
      var delUid = normalizeUniqueId_(delUidRaw);
      var orphanUidRaw = String(body.orphanedUniqueId || "").trim();
      var orphanUid = normalizeUniqueId_(orphanUidRaw);
      if (!delRecId) return { ok: false, error: "Missing recordId." };
      if (delRecId.indexOf("live_") === 0 || delRecId.indexOf("active_") === 0) {
        var rhRows = readRenterHistory_();
        for (var rhi = 0; rhi < rhRows.length; rhi++) {
          var rh = rhRows[rhi];
          var rhUid = normalizeUniqueId_(rh.uniqueId || rh.renterId || "");
          if (rh.flatId === delFlatId && String(rh.status || "").trim() === "Active" && (!delUid || rhUid === delUid)) {
            deleteRowsByColumnValue_(SHEET_NAMES.RENTER, "ID", rh.id);
          }
        }
      } else {
        deleteRowsByColumnValue_(SHEET_NAMES.RENTER, "ID", delRecId);
      }

      var billIdsToDelete = Array.isArray(body.deletedBillIds) ? body.deletedBillIds : [];
      for (var bi = 0; bi < billIdsToDelete.length; bi++) {
        var bid = String(billIdsToDelete[bi] || "").trim();
        if (!bid) continue;
        deleteRowsByColumnValue_(SHEET_NAMES.BILLS, "ID", bid);
        deleteRowsByColumnValue_(SHEET_NAMES.BILL_INSTALLMENTS, "Bill_ID", bid);
      }
      if (delFlatId && (delUid || delUidRaw)) {
        var sheetBills = readBills_();
        for (var sbi = 0; sbi < sheetBills.length; sbi++) {
          var sb = sheetBills[sbi];
          if (String(sb.flatId || "").trim() !== delFlatId) continue;
          var sbUidRaw = String(sb.uniqueId || sb.renterId || "").trim();
          var sbUidDigits = normalizeUniqueId_(sbUidRaw);
          if ((delUid && sbUidDigits === delUid) || (delUidRaw && sbUidRaw.toLowerCase() === delUidRaw.toLowerCase())) {
            deleteRowsByColumnValue_(SHEET_NAMES.BILLS, "ID", sb.id);
            deleteRowsByColumnValue_(SHEET_NAMES.BILL_INSTALLMENTS, "Bill_ID", sb.id);
          }
        }
      }

      var candidateDeletedUids = [];
      if (Array.isArray(body.deletedUniqueIds)) {
        for (var ui = 0; ui < body.deletedUniqueIds.length; ui++) {
          var cuv = String(body.deletedUniqueIds[ui] || "").trim();
          if (cuv && cuv.toUpperCase() !== "VACANT") candidateDeletedUids.push(cuv);
        }
      }
      if (orphanUidRaw && orphanUidRaw.toUpperCase() !== "VACANT") candidateDeletedUids.push(orphanUidRaw);
      if (orphanUid) candidateDeletedUids.push(orphanUid);

      if (candidateDeletedUids.length > 0) {
        var remainingFlats = readFlats_();
        var activeUidInUse = false;
        var checkUid = orphanUid || delUid;
        if (checkUid) {
          for (var fi = 0; fi < remainingFlats.length; fi++) {
            var rf = remainingFlats[fi];
            var rfStatus = String(rf.renterStatus || rf.status || "").trim();
            if (!String(rf.renterName || "").trim() || rfStatus === "Vacant" || rfStatus === "Left") continue;
            if (delFlatId && body.resetActiveFlat === true && rf.id === delFlatId) continue;
            if (normalizeUniqueId_(rf.uniqueId || rf.renterId) === checkUid) {
              activeUidInUse = true;
              break;
            }
          }
        }
        if (!activeUidInUse) {
          var seenUidDel = {};
          for (var du = 0; du < candidateDeletedUids.length; du++) {
            var valToDel = String(candidateDeletedUids[du] || "").trim();
            if (!valToDel || seenUidDel[valToDel]) continue;
            seenUidDel[valToDel] = true;
            deleteRowsByColumnValue_(SHEET_NAMES.USED_UNIQUE_IDS, "Unique ID", valToDel);
          }
        }
      }

      if (Array.isArray(body.driveFileIds)) {
        for (var di = 0; di < body.driveFileIds.length; di++) {
          var safeFid = extractDriveFileIdFromInput_(body.driveFileIds[di]);
          if (safeFid) deleteDriveFileByIdSilent_(safeFid);
        }
      }
      return { ok: true, id: delRecId };
    }

    case "add_expense":
    case "save_expense": {
      if (!body.expense || typeof body.expense !== "object") {
        return { ok: false, error: "Missing expense payload." };
      }
      var expObj = body.expense;
      if (!expObj.id) expObj.id = "exp_" + Date.now();
      upsertRowDynamic_(SHEET_NAMES.EXPENSES, "ID", expObj.id, expenseToFields_(expObj));
      return { ok: true, id: String(expObj.id) };
    }

    case "delete_expense": {
      if (!body.expenseId) return { ok: false, error: "Missing expenseId." };
      deleteRowsByColumnValue_(SHEET_NAMES.EXPENSES, "ID", String(body.expenseId));
      return { ok: true };
    }

    case "send_message":
    case "save_message": {
      if (!body.message || typeof body.message !== "object") {
        return { ok: false, error: "Missing message payload." };
      }
      var msgObj = body.message;
      if (!msgObj.id) msgObj.id = "msg_" + Date.now();
      upsertRowDynamic_(SHEET_NAMES.MESSAGES, "ID", msgObj.id, messageToFields_(msgObj));
      return { ok: true, id: String(msgObj.id) };
    }

    case "mark_messages_read": {
      markAllMessagesReadInSheet_();
      return { ok: true };
    }

    /* ----- SITE 2 ADMIN PANEL & SITE 3 UTR VERIFICATION SHEET ACTIONS ----- */
    case "submit_utr_payment":
    case "save_utr_payment": {
      var utrObj = body.payment || body.utr || body;
      var paymentId = String(utrObj.id || utrObj.paymentId || ("UTR_" + Date.now())).trim();
      upsertRowDynamic_(
        SHEET_NAMES.UTR_PAYMENTS,
        "Payment_ID",
        paymentId,
        utrPaymentToFields_(utrObj, paymentId)
      );
      return { ok: true, id: paymentId, data: readUtrPayments_() };
    }

    case "approve_utr_payment": {
      return approveUtrPaymentLocked_(body);
    }

    case "revert_utr_payment": {
      return revertUtrPaymentLocked_(body);
    }

    case "reject_utr_payment": {
      return rejectUtrPaymentLocked_(body);
    }

    case "delete_utr_proof_only": {
      return deleteUtrProofOnlyLocked_(body);
    }

    case "delete_utr_payment": {
      var delUtrId = String(body.paymentId || body.id || "").trim();
      if (!delUtrId) return { ok: false, error: "Missing paymentId." };
      var existingUtrRow = findUtrPaymentById_(delUtrId);
      var delFileId = String(body.proofFileId || (existingUtrRow ? existingUtrRow.proofFileId : "") || "").trim();
      var delFileUrl = String(body.proofUrl || (existingUtrRow ? existingUtrRow.proofUrl : "") || "").trim();
      deleteRowsByColumnValue_(SHEET_NAMES.UTR_PAYMENTS, "Payment_ID", delUtrId);
      if (delFileId || delFileUrl) {
        try {
          deleteDriveFilePermanently_({
            fileId: delFileId,
            fileUrl: delFileUrl,
          });
        } catch (driveDelErr) {}
      }
      return { ok: true, id: delUtrId, data: readUtrPayments_() };
    }

    case "submit_maintenance_ticket":
    case "save_maintenance_ticket": {
      var tkObj = body.ticket || body;
      var ticketId = String(tkObj.id || tkObj.ticketId || ("TKT_" + Date.now())).trim();
      upsertRowDynamic_(
        SHEET_NAMES.MAINTENANCE_TICKETS,
        "Ticket_ID",
        ticketId,
        maintenanceTicketToFields_(tkObj, ticketId)
      );
      return { ok: true, id: ticketId, data: readMaintenanceTickets_() };
    }

    case "update_maintenance_ticket_status": {
      var updTicketId = String(body.ticketId || body.id || "").trim();
      if (!updTicketId) return { ok: false, error: "Missing ticketId." };
      var patchFields = {
        Ticket_ID: updTicketId,
        Status: String(body.status || "Open").trim(),
        Updated_At: istIsoTimestamp_(),
      };
      if (body.adminNotes !== undefined) {
        patchFields.Admin_Notes = String(body.adminNotes || "").trim();
      }
      upsertRowDynamic_(SHEET_NAMES.MAINTENANCE_TICKETS, "Ticket_ID", updTicketId, patchFields);
      return { ok: true, id: updTicketId, data: readMaintenanceTickets_() };
    }

    case "delete_maintenance_ticket": {
      var delTkId = String(body.ticketId || body.id || "").trim();
      if (!delTkId) return { ok: false, error: "Missing ticketId." };
      deleteRowsByColumnValue_(SHEET_NAMES.MAINTENANCE_TICKETS, "Ticket_ID", delTkId);
      return { ok: true, id: delTkId, data: readMaintenanceTickets_() };
    }

    case "save_contact_settings": {
      var contactObj = body.contact || body;
      var scopeKey = String(contactObj.scopeKey || "all").trim() || "all";
      upsertRowDynamic_(
        SHEET_NAMES.CONTACT_SETTINGS,
        "Scope_Key",
        scopeKey,
        contactSettingToFields_(contactObj, scopeKey)
      );
      return { ok: true, scopeKey: scopeKey, data: readContactSettings_() };
    }

    /* ----- LAND RECORD (REBUILT V2) & FIXED DEPOSIT (FD) PURE ROW/COLUMN ACTIONS ----- */
    case "save_land_plot_v2": {
      var plotObj = body.plot || body;
      var plotId = String(plotObj.id || plotObj.plotId || ("PLT_" + Date.now())).trim();
      upsertRowDynamic_(
        SHEET_NAMES.LAND_PLOTS,
        "Plot_ID",
        plotId,
        landPlotV2ToFields_(plotObj, plotId)
      );
      return { ok: true, id: plotId, data: getLandAndFdData_() };
    }

    case "delete_land_plot_v2": {
      var delPlotId = String(body.plotId || body.id || "").trim();
      if (!delPlotId) return { ok: false, error: "Missing plotId." };
      deleteRowsByColumnValue_(SHEET_NAMES.LAND_PLOTS, "Plot_ID", delPlotId);
      deleteRowsByColumnValue_(SHEET_NAMES.LAND_RECEIPTS, "Plot_ID", delPlotId);
      return { ok: true, id: delPlotId, data: getLandAndFdData_() };
    }

    case "save_land_receipt_v2": {
      var recObj = body.receipt || body;
      var receiptId = String(recObj.id || recObj.receiptId || ("RCPT_" + Date.now())).trim();
      upsertRowDynamic_(
        SHEET_NAMES.LAND_RECEIPTS,
        "Receipt_ID",
        receiptId,
        landReceiptV2ToFields_(recObj, receiptId)
      );
      return { ok: true, id: receiptId, data: getLandAndFdData_() };
    }

    case "archive_former_bataidar_v2": {
      var archObj = body.archiveRecord || body;
      var archiveId = String(archObj.id || archObj.archiveId || ("FBAT_" + Date.now())).trim();
      upsertRowDynamic_(
        SHEET_NAMES.FORMER_BATAIDARS,
        "Archive_ID",
        archiveId,
        formerBataidarV2ToFields_(archObj, archiveId)
      );
      if (body.updatedPlot && body.updatedPlot.id) {
        upsertRowDynamic_(
          SHEET_NAMES.LAND_PLOTS,
          "Plot_ID",
          String(body.updatedPlot.id).trim(),
          landPlotV2ToFields_(body.updatedPlot, body.updatedPlot.id)
        );
      }
      return { ok: true, id: archiveId, data: getLandAndFdData_() };
    }

    case "save_fd_entry": {
      var fdObj = body.entry || body.fd || body;
      var entryId = String(fdObj.id || fdObj.entryId || ("FD_" + Date.now())).trim();
      upsertRowDynamic_(
        SHEET_NAMES.FD_PORTFOLIO,
        "Entry_ID",
        entryId,
        fdPortfolioToFields_(fdObj, entryId)
      );
      return { ok: true, id: entryId, data: getLandAndFdData_() };
    }

    case "delete_fd_entry": {
      var delFdId = String(body.entryId || body.id || "").trim();
      if (!delFdId) return { ok: false, error: "Missing entryId." };
      deleteRowsByColumnValue_(SHEET_NAMES.FD_PORTFOLIO, "Entry_ID", delFdId);
      return { ok: true, id: delFdId, data: getLandAndFdData_() };
    }

    case "save_renter_leave_reason":
    case "update_renter_leave_reason": {
      return saveRenterLeaveReasonLocked_(body);
    }

    case "save_family_members": {
      return saveFamilyMembersLocked_(body);
    }

    default:
      return { ok: false, error: "Unsupported action: " + action };
  }
}

/* ============================================================================
 * SHEET CREATION & NON-DESTRUCTIVE STRUCTURE HELPERS
 * ========================================================================== */

function styleHeaderCells_(range) {
  range
    .setBackground("#0f172a")
    .setFontColor("#ffffff")
    .setFontWeight("bold")
    .setHorizontalAlignment("left");
}

function getAllManagedSheetNames_() {
  return [
    SHEET_NAMES.PROPERTY,
    SHEET_NAMES.FLAT,
    SHEET_NAMES.RENTER,
    SHEET_NAMES.BILLS,
    SHEET_NAMES.USED_UNIQUE_IDS,
    SHEET_NAMES.EXPENSES,
    SHEET_NAMES.MESSAGES,
    SHEET_NAMES.FAMILY_MEMBERS,
    SHEET_NAMES.BILL_INSTALLMENTS,
    SHEET_NAMES.UPLOADS,
    SHEET_NAMES.UTR_PAYMENTS,
    SHEET_NAMES.MAINTENANCE_TICKETS,
    SHEET_NAMES.CONTACT_SETTINGS,
    SHEET_NAMES.LAND_PLOTS,
    SHEET_NAMES.FARMING_PARTNERS,
    SHEET_NAMES.LAND_ALLOTMENTS,
    SHEET_NAMES.FD_PORTFOLIO,
  ];
}

function getOrCreateSheet_(sheetName) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(sheetName);
  var defaultHeaders = SHEET_HEADERS[sheetName] || ["ID", "Updated_At"];

  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
    var maxCols = sheet.getMaxColumns();
    if (maxCols < defaultHeaders.length) {
      sheet.insertColumnsAfter(maxCols, defaultHeaders.length - maxCols);
    } else if (maxCols > defaultHeaders.length) {
      sheet.deleteColumns(defaultHeaders.length + 1, maxCols - defaultHeaders.length);
    }
    var headerRange = sheet.getRange(1, 1, 1, defaultHeaders.length);
    headerRange.setValues([defaultHeaders]);
    styleHeaderCells_(headerRange);
    sheet.setFrozenRows(1);
    return sheet;
  }

  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow === 0 || lastCol === 0) {
    if (sheet.getMaxColumns() < defaultHeaders.length) {
      sheet.insertColumnsAfter(sheet.getMaxColumns(), defaultHeaders.length - sheet.getMaxColumns());
    }
    var emptyRange = sheet.getRange(1, 1, 1, defaultHeaders.length);
    emptyRange.setValues([defaultHeaders]);
    styleHeaderCells_(emptyRange);
    sheet.setFrozenRows(1);
    return sheet;
  }

  var row1 = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  if (isRowEmpty_(row1)) {
    if (sheet.getMaxColumns() < defaultHeaders.length) {
      sheet.insertColumnsAfter(sheet.getMaxColumns(), defaultHeaders.length - sheet.getMaxColumns());
    }
    var blankRange = sheet.getRange(1, 1, 1, defaultHeaders.length);
    blankRange.setValues([defaultHeaders]);
    styleHeaderCells_(blankRange);
    sheet.setFrozenRows(1);
  }

  return sheet;
}

function ensureAllSheetsExist_() {
  var names = getAllManagedSheetNames_();
  for (var i = 0; i < names.length; i++) {
    getOrCreateSheet_(names[i]);
  }
  PropertiesService.getScriptProperties().setProperty(SCHEMA_VERSION_KEY, CURRENT_SCHEMA_VERSION);
  return { ok: true, sheetsChecked: names };
}

function resetAndBuildSpreadsheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var tempName = "__KH_RESET_TMP_" + Date.now();
  var tempSheet = ss.insertSheet(tempName);

  var existingSheets = ss.getSheets();
  for (var i = 0; i < existingSheets.length; i++) {
    var sh = existingSheets[i];
    if (sh.getName() !== tempName) {
      ss.deleteSheet(sh);
    }
  }

  var orderedNames = getAllManagedSheetNames_();
  for (var j = 0; j < orderedNames.length; j++) {
    var name = orderedNames[j];
    var headers = SHEET_HEADERS[name];
    var sheet = ss.insertSheet(name);
    sheet.clear();
    var maxCols = sheet.getMaxColumns();
    if (maxCols > headers.length) {
      sheet.deleteColumns(headers.length + 1, maxCols - headers.length);
    } else if (maxCols < headers.length) {
      sheet.insertColumnsAfter(maxCols, headers.length - maxCols);
    }
    var headerRange = sheet.getRange(1, 1, 1, headers.length);
    headerRange.setValues([headers]);
    styleHeaderCells_(headerRange);
    sheet.setFrozenRows(1);
    sheet.autoResizeColumns(1, headers.length);
  }

  ss.deleteSheet(tempSheet);
  var folder = getTargetFolder_(DRIVE_FOLDER_ID);

  PropertiesService.getScriptProperties().setProperty(SCHEMA_VERSION_KEY, CURRENT_SCHEMA_VERSION);

  return {
    ok: true,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    sheetsCreated: orderedNames,
    driveFolderId: folder.getId(),
    driveFolderName: folder.getName(),
    message:
      "Cleared all existing sheet data and auto-created Property, Flat, Renter, Bills and companion tables.",
  };
}

/* ============================================================================
 * STRICT FIXED-COLUMN ENGINE (ZERO SNAPSHOT COLUMNS, ZERO JSON CELLS)
 * ========================================================================== */

function normalizeHeaderKey_(name) {
  return String(name || "")
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, "");
}

function isCellEmpty_(val) {
  if (val === null || val === undefined) return true;
  if (typeof val === "string") return val.trim() === "";
  return false;
}

function isRowEmpty_(row) {
  if (!row || !row.length) return true;
  for (var i = 0; i < row.length; i++) {
    if (!isCellEmpty_(row[i])) return false;
  }
  return true;
}

function readHeaders_(sheet) {
  var lastCol = sheet.getLastColumn();
  if (lastCol < 1) return [];
  var rawHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var headers = [];
  for (var i = 0; i < rawHeaders.length; i++) {
    headers.push(String(rawHeaders[i] || "").trim());
  }
  while (headers.length > 0 && headers[headers.length - 1] === "") {
    headers.pop();
  }
  return headers;
}

function findHeaderIndex_(headers, targetHeader) {
  var normTarget = normalizeHeaderKey_(targetHeader);
  if (!normTarget) return -1;
  for (var i = 0; i < headers.length; i++) {
    if (normalizeHeaderKey_(headers[i]) === normTarget) {
      return i;
    }
  }
  return -1;
}

function isForbiddenColumnName_(colName) {
  var raw = String(colName || "").trim().toLowerCase();
  var norm = normalizeHeaderKey_(raw);
  if (!norm) return true;
  if (norm === "payloadjson") return true;
  if (raw === "snapshot" || raw.indexOf("snapshot_") === 0 || norm === "snapshot" || norm.indexOf("snapshot") === 0) {
    return true;
  }
  return false;
}

function isRawJsonString_(str) {
  if (typeof str !== "string") return false;
  var trimmed = str.trim();
  if (trimmed.length < 2) return false;
  var first = trimmed.charAt(0);
  var last = trimmed.charAt(trimmed.length - 1);
  if (!((first === "{" && last === "}") || (first === "[" && last === "]"))) return false;
  try {
    var parsed = JSON.parse(trimmed);
    return parsed !== null && typeof parsed === "object";
  } catch (_err) {
    return false;
  }
}

function sanitizeCellValue_(val) {
  if (val === null || val === undefined) return "";
  if (typeof val === "boolean") return val;
  if (typeof val === "number") return isNaN(val) || !isFinite(val) ? 0 : val;
  if (val instanceof Date) return formatDateYMD_(val);
  if (Array.isArray(val)) {
    var scalarParts = [];
    for (var i = 0; i < val.length; i++) {
      var item = val[i];
      if (item === null || item === undefined || typeof item === "object") continue;
      var sItem = String(item).trim();
      if (sItem && !isRawJsonString_(sItem)) scalarParts.push(sItem);
    }
    return scalarParts.join(", ");
  }
  if (typeof val === "object") {
    return "";
  }
  var str = String(val);
  if (isRawJsonString_(str)) {
    return "";
  }
  return str;
}

function areSheetCellValuesEqual_(existingVal, nextVal) {
  var aEmpty = isCellEmpty_(existingVal);
  var bEmpty = isCellEmpty_(nextVal);
  if (aEmpty && bEmpty) return true;
  if (aEmpty !== bEmpty) return false;
  if (typeof nextVal === "boolean") {
    return asBool_(existingVal, false) === nextVal;
  }
  if (typeof nextVal === "number") {
    var aNum = Number(existingVal);
    return !isNaN(aNum) && Math.abs(aNum - nextVal) < 0.000001;
  }
  var aStr = existingVal instanceof Date ? formatDateYMD_(existingVal) : String(existingVal).trim();
  var bStr = String(nextVal).trim();
  return aStr === bStr;
}

function findLastNonEmptyRow_(sheet, colCount) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return 1;
  var cols = Math.max(1, colCount || sheet.getLastColumn());
  var values = sheet.getRange(2, 1, lastRow - 1, cols).getValues();
  for (var i = values.length - 1; i >= 0; i--) {
    if (!isRowEmpty_(values[i])) {
      return i + 2;
    }
  }
  return 1;
}

function getFixedWritableHeaders_(sheet, sheetName) {
  var headers = readHeaders_(sheet);
  if (headers.length === 0) {
    return SHEET_HEADERS[sheetName] ? SHEET_HEADERS[sheetName].slice() : ["ID", "Updated_At"];
  }
  if (sheetName === SHEET_NAMES.BILLS && headers.length > 60) {
    // Strictly cap Bills writes to Columns A to BH (60 dedicated columns)
    return headers.slice(0, 60);
  }
  return headers;
}

/**
 * Direct in-place update for an existing Bill row:
 * Locates the exact row by ID and updates ONLY the changed fields directly in their dedicated columns (A to BH).
 * Never appends columns, never writes snapshot_ columns, never stores JSON strings.
 */
function updateExistingBillRowDirect_(billId, incomingFields, changedColumns, fallbackFullBill) {
  var sheet = getOrCreateSheet_(SHEET_NAMES.BILLS);
  var cleanId = String(billId || "").trim();
  if (!cleanId) return { ok: false, mode: "invalid_id", rowIndex: -1, updatedColumns: [] };

  var headers = getFixedWritableHeaders_(sheet, SHEET_NAMES.BILLS);
  var keyColIdx = findHeaderIndex_(headers, "ID");
  if (keyColIdx === -1) return { ok: false, mode: "missing_id_col", rowIndex: -1, updatedColumns: [] };

  var totalCols = headers.length;
  var lastRow = sheet.getLastRow();
  var existingRowIndex = -1;
  var existingRowValues = null;

  if (lastRow >= 2) {
    var allData = sheet.getRange(2, 1, lastRow - 1, totalCols).getValues();
    for (var r = 0; r < allData.length; r++) {
      if (isRowEmpty_(allData[r])) continue;
      if (String(allData[r][keyColIdx] || "").trim() === cleanId) {
        existingRowIndex = r + 2;
        existingRowValues = allData[r];
        break;
      }
    }
  }

  if (existingRowIndex === -1) {
    // Fallback: row does not exist yet in sheet, insert once into fixed columns A-BH
    var insertMap = fallbackFullBill ? billToFields_(fallbackFullBill) : incomingFields || {};
    insertMap.ID = cleanId;
    upsertRowFixed_(SHEET_NAMES.BILLS, "ID", cleanId, insertMap);
    return { ok: true, mode: "inserted_missing", rowIndex: sheet.getLastRow(), updatedColumns: Object.keys(insertMap) };
  }

  var sourceMap = incomingFields && typeof incomingFields === "object" ? incomingFields : {};
  var candidateKeys =
    Array.isArray(changedColumns) && changedColumns.length > 0
      ? changedColumns
      : Object.keys(sourceMap);

  var updatedColumns = [];
  for (var i = 0; i < candidateKeys.length; i++) {
    var colKey = String(candidateKeys[i] || "").trim();
    if (!colKey || isForbiddenColumnName_(colKey)) continue;
    var normCol = normalizeHeaderKey_(colKey);
    if (normCol === "id" || normCol === "updatedat" || normCol === "locked") continue;
    if (!(colKey in sourceMap)) continue;
    var colIdx = findHeaderIndex_(headers, colKey);
    if (colIdx === -1 || colIdx >= totalCols) continue;
    if (isForbiddenColumnName_(headers[colIdx])) continue;

    var nextVal = sanitizeCellValue_(sourceMap[colKey]);
    var prevVal = existingRowValues[colIdx];
    if (!areSheetCellValuesEqual_(prevVal, nextVal)) {
      sheet.getRange(existingRowIndex, colIdx + 1).setValue(nextVal);
      updatedColumns.push(headers[colIdx]);
    }
  }

  if (updatedColumns.length > 0) {
    var updIdx = findHeaderIndex_(headers, "Updated_At");
    if (updIdx !== -1 && updIdx < totalCols) {
      sheet.getRange(existingRowIndex, updIdx + 1).setValue(istIsoTimestamp_());
    }
  }

  return {
    ok: true,
    mode: "direct_row_update",
    rowIndex: existingRowIndex,
    updatedColumns: updatedColumns,
  };
}

function ensureSheetColumnsByHeader_(sheet, requiredHeaders) {
  var headers = readHeaders_(sheet);
  if (!Array.isArray(requiredHeaders) || requiredHeaders.length === 0) return headers;
  var missing = [];
  for (var i = 0; i < requiredHeaders.length; i++) {
    var h = String(requiredHeaders[i] || "").trim();
    if (!h || isForbiddenColumnName_(h)) continue;
    if (findHeaderIndex_(headers, h) === -1) {
      missing.push(h);
    }
  }
  if (missing.length === 0) return headers;

  var startCol = headers.length + 1;
  var neededTotal = headers.length + missing.length;
  var maxCols = sheet.getMaxColumns();
  if (maxCols < neededTotal) {
    sheet.insertColumnsAfter(Math.max(1, maxCols), neededTotal - maxCols);
  }
  var newHeaderRange = sheet.getRange(1, startCol, 1, missing.length);
  newHeaderRange.setValues([missing]);
  styleHeaderCells_(newHeaderRange);
  for (var m = 0; m < missing.length; m++) {
    headers.push(missing[m]);
  }
  return headers;
}

/**
 * Fixed-schema row upsert:
 * Ensures schema-defined columns exist by header name for Flat/Renter (creating missing columns),
 * NEVER writes snapshot_ columns or JSON strings, and skips undefined keys so existing non-empty
 * transfer fields are never overwritten by missing/undefined values.
 */
function upsertRowFixed_(sheetName, keyHeader, keyValue, rawFieldMap) {
  var sheet = getOrCreateSheet_(sheetName);
  var cleanKey = String(keyValue || "").trim();
  if (!cleanKey) return;

  if (sheetName === SHEET_NAMES.FLAT || sheetName === SHEET_NAMES.RENTER) {
    ensureSheetColumnsByHeader_(sheet, SHEET_HEADERS[sheetName] || []);
  }

  var headers = getFixedWritableHeaders_(sheet, sheetName);
  var keyColIdx = findHeaderIndex_(headers, keyHeader);
  var totalCols = headers.length;
  if (totalCols < 1) return;

  var fieldMap = rawFieldMap && typeof rawFieldMap === "object" ? rawFieldMap : {};
  var fieldKeys = Object.keys(fieldMap);
  var lastRow = sheet.getLastRow();

  var existingRowIndex = -1;
  var existingRowValues = null;

  if (lastRow >= 2 && keyColIdx !== -1) {
    var allData = sheet.getRange(2, 1, lastRow - 1, totalCols).getValues();
    for (var r = 0; r < allData.length; r++) {
      if (isRowEmpty_(allData[r])) continue;
      if (String(allData[r][keyColIdx] || "").trim() === cleanKey) {
        existingRowIndex = r + 2;
        existingRowValues = allData[r];
        break;
      }
    }
  }

  if (existingRowIndex !== -1) {
    for (var f = 0; f < fieldKeys.length; f++) {
      var fk = fieldKeys[f];
      if (fieldMap[fk] === undefined) continue;
      if (isForbiddenColumnName_(fk)) continue;
      var idx = findHeaderIndex_(headers, fk);
      if (idx === -1 || idx >= totalCols || isForbiddenColumnName_(headers[idx])) continue;
      var nextVal = sanitizeCellValue_(fieldMap[fk]);
      if (!areSheetCellValuesEqual_(existingRowValues[idx], nextVal)) {
        sheet.getRange(existingRowIndex, idx + 1).setValue(nextVal);
      }
    }
    if (keyColIdx !== -1 && String(existingRowValues[keyColIdx] || "").trim() !== cleanKey) {
      sheet.getRange(existingRowIndex, keyColIdx + 1).setValue(cleanKey);
    }
    return;
  }

  var outRow = new Array(totalCols);
  for (var c = 0; c < totalCols; c++) {
    outRow[c] = "";
  }
  for (var k = 0; k < fieldKeys.length; k++) {
    var colKey = fieldKeys[k];
    if (fieldMap[colKey] === undefined) continue;
    if (isForbiddenColumnName_(colKey)) continue;
    var colIdx = findHeaderIndex_(headers, colKey);
    if (colIdx !== -1 && colIdx < totalCols && !isForbiddenColumnName_(headers[colIdx])) {
      outRow[colIdx] = sanitizeCellValue_(fieldMap[colKey]);
    }
  }
  if (keyColIdx !== -1) {
    outRow[keyColIdx] = cleanKey;
  }

  var targetRow = findLastNonEmptyRow_(sheet, totalCols) + 1;
  sheet.getRange(targetRow, 1, 1, totalCols).setValues([outRow]);
}

function upsertRowDynamic_(sheetName, keyHeader, keyValue, rawFieldMap) {
  return upsertRowFixed_(sheetName, keyHeader, keyValue, rawFieldMap);
}

function deleteRowsByColumnValue_(sheetName, columnHeader, targetValue) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) return;
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return;
  var headers = readHeaders_(sheet);
  var colIdx = findHeaderIndex_(headers, columnHeader);
  if (colIdx === -1) return;

  var cleanTarget = String(targetValue || "").trim();
  if (!cleanTarget) return;

  var colValues = sheet.getRange(2, colIdx + 1, lastRow - 1, 1).getValues();
  for (var i = colValues.length - 1; i >= 0; i--) {
    if (String(colValues[i][0] || "").trim() === cleanTarget) {
      sheet.deleteRow(i + 2);
    }
  }
}

function readRawSheetMaps_(sheetName) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) return [];
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return [];

  var headers = getFixedWritableHeaders_(sheet, sheetName);
  if (headers.length === 0) return [];

  var rows = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  var results = [];

  for (var r = 0; r < rows.length; r++) {
    var row = rows[r];
    if (isRowEmpty_(row)) continue;

    var map = {};
    var normMap = {};
    var hasAnyValue = false;

    for (var c = 0; c < headers.length; c++) {
      var h = headers[c];
      if (!h || isForbiddenColumnName_(h)) continue;
      var val = row[c];
      if (typeof val === "string" && isRawJsonString_(val)) continue;
      if (!isCellEmpty_(val)) hasAnyValue = true;
      map[h] = val;
      normMap[normalizeHeaderKey_(h)] = val;
    }

    if (!hasAnyValue) continue;
    results.push({ raw: map, map: map, norm: normMap, headers: headers });
  }

  return results;
}

/* ============================================================================
 * VALUE NORMALIZATION & DATE HELPERS
 * ========================================================================== */

function pickVal_(normMap, aliases) {
  for (var i = 0; i < aliases.length; i++) {
    var k = normalizeHeaderKey_(aliases[i]);
    if (k in normMap && !isCellEmpty_(normMap[k])) {
      return normMap[k];
    }
  }
  return "";
}

function asString_(val, fallback) {
  if (isCellEmpty_(val)) return fallback !== undefined ? fallback : "";
  if (val instanceof Date) return formatDateYMD_(val);
  return String(val).trim();
}

function asDateString_(val, fallback) {
  if (isCellEmpty_(val)) return fallback !== undefined ? fallback : "";
  if (val instanceof Date) return formatDateYMD_(val);
  return String(val).trim();
}

function istIsoTimestamp_(input) {
  var dt = input instanceof Date ? input : input !== undefined ? new Date(input) : new Date();
  if (isNaN(dt.getTime())) dt = new Date();
  return Utilities.formatDate(dt, TIMEZONE_IST, "yyyy-MM-dd'T'HH:mm:ss'+05:30'");
}

function istDateString_(input) {
  var dt = input instanceof Date ? input : input !== undefined ? new Date(input) : new Date();
  if (isNaN(dt.getTime())) dt = new Date();
  return Utilities.formatDate(dt, TIMEZONE_IST, "yyyy-MM-dd");
}

function asIsoString_(val, fallback) {
  if (isCellEmpty_(val)) return fallback !== undefined ? fallback : "";
  if (val instanceof Date) return istIsoTimestamp_(val);
  return String(val).trim();
}

function formatDateYMD_(dt) {
  return istDateString_(dt);
}

function asNumber_(val, fallback) {
  if (isCellEmpty_(val)) return fallback !== undefined ? fallback : 0;
  var n = Number(val);
  return isNaN(n) ? (fallback !== undefined ? fallback : 0) : n;
}

function asBool_(val, fallback) {
  if (isCellEmpty_(val)) return fallback !== undefined ? fallback : false;
  if (typeof val === "boolean") return val;
  var s = String(val).trim().toLowerCase();
  if (s === "true" || s === "1" || s === "yes") return true;
  if (s === "false" || s === "0" || s === "no") return false;
  return fallback !== undefined ? fallback : false;
}

function attachUnmappedColumns_(targetObj, rawMap, knownHeaders) {
  // Strictly disabled for snapshot/JSON safety: only known dedicated schema columns are mapped.
  return targetObj;
}

/* ============================================================================
 * CLEAN ENTITY <-> DEDICATED COLUMNS MAPPERS (WRITE + READ)
 * ========================================================================== */

function propertyToFields_(p) {
  var now = istIsoTimestamp_();
  return {
    ID: String(p.id || ""),
    Name: String(p.name || ""),
    Address: String(p.address || ""),
    UPI_ID: String(p.upiId || ""),
    UPI_Display_Name: String(p.upiDisplayName == null ? "" : p.upiDisplayName).trim(),
    Owner_Phone: String(p.ownerPhone || ""),
    Created_At: String(p.createdAt || istDateString_()),
    Created_At_Ms: Number(p.createdAtMs || Date.now()),
    Updated_At: now,
  };
}

function readProperties_() {
  var rows = readRawSheetMaps_(SHEET_NAMES.PROPERTY);
  var list = [];
  for (var i = 0; i < rows.length; i++) {
    var n = rows[i].norm;
    var id = asString_(pickVal_(n, ["ID"]));
    var name = asString_(pickVal_(n, ["Name"]));
    if (!id && !name) continue;
    var prop = {
      id: id || "prop_row_" + (i + 2),
      name: name,
      address: asString_(pickVal_(n, ["Address"])),
      upiId: asString_(pickVal_(n, ["UPI_ID", "upiId"])),
      upiDisplayName: asString_(pickVal_(n, ["UPI_Display_Name", "upiDisplayName"])),
      ownerPhone: asString_(pickVal_(n, ["Owner_Phone", "ownerPhone"])),
      createdAt: asDateString_(pickVal_(n, ["Created_At", "createdAt"])),
      createdAtMs: asNumber_(pickVal_(n, ["Created_At_Ms", "createdAtMs"]), 0),
    };
    attachUnmappedColumns_(prop, rows[i].raw, SHEET_HEADERS.Property);
    list.push(prop);
  }
  return list;
}

function normalizeRentPaymentMode_(val) {
  var s = String(val === null || val === undefined ? "" : val).trim();
  if (!s) return "Advance";
  var low = s.toLowerCase();
  if (low === "rent in arrears" || low === "postpaid" || low === "arrears") {
    return "Rent in Arrears";
  }
  return "Advance";
}

function prepareFlatObject_(raw) {
  var f = raw || {};
  var bhk = f.bhk || {};
  var checklist = f.checklist || {};
  var copy = {};
  var rawKeys = Object.keys(f);
  for (var i = 0; i < rawKeys.length; i++) {
    copy[rawKeys[i]] = f[rawKeys[i]];
  }
  copy.id = String(f.id || "flat_" + Date.now());
  copy.propertyId = String(f.propertyId || "");
  copy.flatName = String(f.flatName || "").trim();
  copy.rentAmount = Number(f.rentAmount || 0);
  copy.renterName = String(f.renterName || "").trim();
  copy.uniqueId = String(f.uniqueId || f.renterId || "").trim();
  copy.renterId = copy.uniqueId;
  copy.aadhaarNumber = String(f.aadhaarNumber || "");
  copy.mobileNumber = String(f.mobileNumber || "").trim();
  copy.altMobileNumber = String(f.altMobileNumber || "");
  copy.address = String(f.address || "");
  copy.rentPaymentMode = normalizeRentPaymentMode_(f.rentPaymentMode || f.Rent_Payment_Mode);
  copy.totalFamilyMembers =
    f.totalFamilyMembers !== undefined && f.totalFamilyMembers !== null
      ? Number(f.totalFamilyMembers)
      : 0;
  copy.familyMembers = Array.isArray(f.familyMembers) ? f.familyMembers : [];
  copy.renterStatus = String(f.renterStatus || (copy.renterName ? "Active" : "Vacant"));
  copy.joinDate = String(f.joinDate || "");
  copy.endDate = String(f.endDate || "");
  copy.renterPhotoUrl = String(f.renterPhotoUrl || "");
  copy.aadhaarFrontUrl = String(f.aadhaarFrontUrl || "");
  copy.aadhaarBackUrl = String(f.aadhaarBackUrl || "");
  copy.pngNumber = String(f.pngNumber || "");
  copy.pngMeterNumber = String(f.pngMeterNumber || "");
  copy.pngFixedRate = Number(f.pngFixedRate || 0);
  copy.waterNumber = String(f.waterNumber || "");
  copy.waterMeterNumber = String(f.waterMeterNumber || "");
  copy.waterFixedRate = Number(f.waterFixedRate || 0);
  copy.electricityMeterNumber = String(f.electricityMeterNumber || "");
  copy.electricityFixedRate = Number(f.electricityFixedRate || 0);
  copy.bhk = {
    flatLocation: String(bhk.flatLocation || ""),
    rooms: Number(bhk.rooms || 0),
    kitchen: Number(bhk.kitchen || 0),
    bathroom: Number(bhk.bathroom || 0),
    hall: Number(bhk.hall || 0),
  };
  copy.checklist = {
    ceilingFans: Number(checklist.ceilingFans || 0),
    ledBulbsTubes: Number(checklist.ledBulbsTubes || 0),
    geyserExhaust: Number(checklist.geyserExhaust || 0),
    doorKeysHanded: Number(checklist.doorKeysHanded || 0),
    subMeterSealStatus: String(checklist.subMeterSealStatus || "Not Applicable"),
    wallPaintAndTaps: String(checklist.wallPaintAndTaps || "Fresh / Good Condition"),
    remarks: String(checklist.remarks || ""),
  };
  copy.lastElectricityReading = Number(f.lastElectricityReading || 0);
  copy.lastPngReading = Number(f.lastPngReading || 0);
  copy.lastWaterReading = Number(f.lastWaterReading || 0);
  copy.lastReadingMonth = String(f.lastReadingMonth || "");
  copy.assignedAtMs = Number(f.assignedAtMs || 0);
  copy.balanceResetAtMs = Number(f.balanceResetAtMs || 0);
  return copy;
}

function flatToFields_(f) {
  var now = istIsoTimestamp_();
  var bhk = f.bhk || {};
  var checklist = f.checklist || {};
  var hasBhk =
    Number(bhk.rooms || 0) > 0 ||
    Number(bhk.kitchen || 0) > 0 ||
    Number(bhk.bathroom || 0) > 0 ||
    Number(bhk.hall || 0) > 0;
  var bhkText = hasBhk
    ? (bhk.rooms || 0) +
      " BHK (" +
      (bhk.rooms || 0) +
      "R, " +
      (bhk.kitchen || 0) +
      "K, " +
      (bhk.bathroom || 0) +
      "B, " +
      (bhk.hall || 0) +
      "H)"
    : "";
  var hasRenter = Boolean(String(f.renterName || "").trim());

  var statusVal = hasRenter ? String(f.renterStatus || f.status || "Active") : "Vacant";

  var fields = {
    ID: String(f.id || ""),
    Property_ID: String(f.propertyId || ""),
    Flat_Name: String(f.flatName || ""),
    Rent_Amount: Number(f.rentAmount || 0),
    Renter_Name: String(f.renterName || ""),
    "Unique ID": String(f.uniqueId || f.renterId || ""),
    Aadhaar_Number: String(f.aadhaarNumber || ""),
    Mobile_Number: String(f.mobileNumber || ""),
    Alt_Mobile: String(f.altMobileNumber || ""),
    Address: String(f.address || ""),
    Rent_Payment_Mode: normalizeRentPaymentMode_(f.rentPaymentMode || f.Rent_Payment_Mode),
    Total_Family_Members: hasRenter ? Number(f.totalFamilyMembers || 1) : 0,
    Renter_Status: statusVal,
    Join_Date: String(f.joinDate || ""),
    End_Date: String(f.endDate || ""),
    Elec_Meter_No: String(f.electricityMeterNumber || ""),
    Elec_Rate: Number(f.electricityFixedRate || 0),
    Last_Elec_Reading: Number(f.lastElectricityReading || 0),
    PNG_No: String(f.pngNumber || ""),
    PNG_Meter_No: String(f.pngMeterNumber || ""),
    PNG_Rate: Number(f.pngFixedRate || 0),
    Last_PNG_Reading: Number(f.lastPngReading || 0),
    Water_No: String(f.waterNumber || ""),
    Water_Meter_No: String(f.waterMeterNumber || ""),
    Water_Rate: Number(f.waterFixedRate || 0),
    Last_Water_Reading: Number(f.lastWaterReading || 0),
    Last_Reading_Month: String(f.lastReadingMonth || ""),
    Assigned_At_Ms: Number(f.assignedAtMs || 0),
    Balance_Reset_At_Ms: Number(f.balanceResetAtMs || 0),
    BHK_Flat_Location: String(bhk.flatLocation || ""),
    BHK_Rooms: Number(bhk.rooms || 0),
    BHK_Kitchen: Number(bhk.kitchen || 0),
    BHK_Bathroom: Number(bhk.bathroom || 0),
    BHK_Hall: Number(bhk.hall || 0),
    BHK_Summary: bhkText,
    Checklist_Ceiling_Fans: Number(checklist.ceilingFans || 0),
    Checklist_LED_Bulbs: Number(checklist.ledBulbsTubes || 0),
    Checklist_Geyser_Exhaust: Number(checklist.geyserExhaust || 0),
    Checklist_Door_Keys: Number(checklist.doorKeysHanded || 0),
    Checklist_SubMeter_Seal: String(checklist.subMeterSealStatus || "Not Applicable"),
    Checklist_Wall_Paint_Taps: String(checklist.wallPaintAndTaps || "Fresh / Good Condition"),
    Checklist_Remarks: String(checklist.remarks || ""),
    Renter_Photo_URL: String(f.renterPhotoUrl || ""),
    Aadhaar_Front_URL: String(f.aadhaarFrontUrl || ""),
    Aadhaar_Back_URL: String(f.aadhaarBackUrl || ""),
    Updated_At: now,
  };
  if (f.leaveReason !== undefined) {
    fields.Leave_Reason = String(f.leaveReason || "").trim();
  }

  if (!hasRenter || statusVal === "Vacant" || statusVal === "Left") {
    if (!hasRenter || statusVal === "Vacant") {
      fields.Leave_Reason = "";
    }
    fields.Shift_Text = "";
    fields.Opening_Due = 0;
    fields.Opening_Advance = 0;
    fields.Carried_Forward_Due = 0;
    fields.Carried_Forward_Advance = 0;
    fields.Carried_Forward_Amount = 0;
    fields.Carried_Forward_Type = "";
    fields.Shifted_From_Flat_ID = "";
    fields.Shifted_From_Flat_Name = "";
    fields.Shifted_From_Property_Name = "";
    fields.Shifted_Date = "";
    if (f.shiftedToFlatId !== undefined) fields.Shifted_To_Flat_ID = String(f.shiftedToFlatId || "");
    if (f.shiftedToFlatName !== undefined) fields.Shifted_To_Flat_Name = String(f.shiftedToFlatName || "");
    if (f.shiftedToPropertyName !== undefined) fields.Shifted_To_Property_Name = String(f.shiftedToPropertyName || "");
  } else {
    if (f.shiftText !== undefined) fields.Shift_Text = String(f.shiftText || "");
    if (f.openingDue !== undefined || f.carriedForwardDue !== undefined) {
      var openDue = Math.max(0, roundShiftMoney_(f.openingDue !== undefined ? f.openingDue : f.carriedForwardDue));
      fields.Opening_Due = openDue;
      fields.Carried_Forward_Due = openDue;
    }
    if (f.openingAdvance !== undefined || f.carriedForwardAdvance !== undefined) {
      var openAdv = Math.max(0, roundShiftMoney_(f.openingAdvance !== undefined ? f.openingAdvance : f.carriedForwardAdvance));
      fields.Opening_Advance = openAdv;
      fields.Carried_Forward_Advance = openAdv;
    }
    if (f.carriedForwardAmount !== undefined) {
      fields.Carried_Forward_Amount = Math.max(0, roundShiftMoney_(f.carriedForwardAmount));
    } else if (fields.Opening_Due !== undefined || fields.Opening_Advance !== undefined) {
      var effDue = Number(fields.Opening_Due || 0);
      var effAdv = Number(fields.Opening_Advance || 0);
      fields.Carried_Forward_Amount = effDue > 0 ? effDue : effAdv;
    }
    if (f.carriedForwardType !== undefined) {
      fields.Carried_Forward_Type = String(f.carriedForwardType || "");
    } else if (fields.Opening_Due !== undefined || fields.Opening_Advance !== undefined) {
      fields.Carried_Forward_Type =
        Number(fields.Opening_Due || 0) > 0
          ? "pending_due"
          : Number(fields.Opening_Advance || 0) > 0
          ? "advance"
          : "";
    }
    if (f.shiftedFromFlatId !== undefined) fields.Shifted_From_Flat_ID = String(f.shiftedFromFlatId || "");
    if (f.shiftedFromFlatName !== undefined) fields.Shifted_From_Flat_Name = String(f.shiftedFromFlatName || "");
    if (f.shiftedFromPropertyName !== undefined) fields.Shifted_From_Property_Name = String(f.shiftedFromPropertyName || "");
    if (f.shiftedDate !== undefined) fields.Shifted_Date = String(f.shiftedDate || "");
    if (f.shiftedToFlatId !== undefined) fields.Shifted_To_Flat_ID = String(f.shiftedToFlatId || "");
    if (f.shiftedToFlatName !== undefined) fields.Shifted_To_Flat_Name = String(f.shiftedToFlatName || "");
    if (f.shiftedToPropertyName !== undefined) fields.Shifted_To_Property_Name = String(f.shiftedToPropertyName || "");
  }

  return fields;
}

function syncFamilyMembers_(flatId, members) {
  if (!flatId) return;
  deleteRowsByColumnValue_(SHEET_NAMES.FAMILY_MEMBERS, "Flat_ID", String(flatId));
  if (!Array.isArray(members) || members.length === 0) return;
  var now = istIsoTimestamp_();
  for (var i = 0; i < members.length; i++) {
    var m = members[i];
    if (!m || !String(m.name || "").trim()) continue;
    var mId = String(m.id || "fm_" + flatId + "_" + i + "_" + Date.now());
    var fields = {
      ID: mId,
      Flat_ID: String(flatId),
      Name: String(m.name || "").trim(),
      Relation: String(m.relation || "Family"),
      Age: String(m.age || ""),
      Mobile: String(m.mobile || ""),
      Aadhaar: String(m.aadhaar || ""),
      Updated_At: now,
    };
    upsertRowFixed_(SHEET_NAMES.FAMILY_MEMBERS, "ID", mId, fields);
  }
}

function syncRenterHistoryFamilyMembers_(histId, uniqueId, members) {
  var cleanHistId = String(histId || "").trim();
  if (!cleanHistId) return;
  var sheet = getOrCreateSheet_(SHEET_NAMES.FAMILY_MEMBERS);
  ensureSheetColumnsByHeader_(sheet, SHEET_HEADERS.FamilyMembers || []);
  var headers = readHeaders_(sheet);
  var histColIdx = findHeaderIndex_(headers, "History_ID");
  var flatColIdx = findHeaderIndex_(headers, "Flat_ID");
  var lastRow = sheet.getLastRow();
  if (lastRow >= 2 && histColIdx !== -1) {
    var vals = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
    for (var r = vals.length - 1; r >= 0; r--) {
      var rowHist = String(vals[r][histColIdx] || "").trim();
      var rowFlat = flatColIdx !== -1 ? String(vals[r][flatColIdx] || "").trim() : "";
      if (rowHist === cleanHistId && !rowFlat) {
        sheet.deleteRow(r + 2);
      }
    }
  }
  var cleanMembers = parseFamilyMembersJson_(members);
  if (cleanMembers.length === 0) return;
  var now = istIsoTimestamp_();
  var cleanUid = String(uniqueId || "").trim();
  for (var i = 0; i < cleanMembers.length; i++) {
    var m = cleanMembers[i];
    var mId = "fm_hist_" + cleanHistId + "_" + i + "_" + String(m.id || i).replace(/[^a-zA-Z0-9_-]/g, "");
    upsertRowFixed_(SHEET_NAMES.FAMILY_MEMBERS, "ID", mId, {
      ID: mId,
      Flat_ID: "",
      History_ID: cleanHistId,
      "Unique ID": cleanUid,
      Name: m.name,
      Relation: m.relation || "Family",
      Age: m.age || "",
      Mobile: m.mobile || "",
      Aadhaar: m.aadhaar || "",
      Updated_At: now,
    });
  }
}

function readFamilyMembersByHistory_() {
  var rows = readRawSheetMaps_(SHEET_NAMES.FAMILY_MEMBERS);
  var byHist = {};
  for (var i = 0; i < rows.length; i++) {
    var n = rows[i].norm;
    var histId = asString_(pickVal_(n, ["History_ID", "historyId"]));
    var name = asString_(pickVal_(n, ["Name"]));
    if (!histId || !name) continue;
    if (!byHist[histId]) byHist[histId] = [];
    byHist[histId].push({
      id: asString_(pickVal_(n, ["ID"])) || "fm_hist_row_" + (i + 2),
      name: name,
      relation: asString_(pickVal_(n, ["Relation"]), "Family"),
      age: asString_(pickVal_(n, ["Age"])),
      mobile: asString_(pickVal_(n, ["Mobile"])),
      aadhaar: asString_(pickVal_(n, ["Aadhaar"])),
    });
  }
  return byHist;
}

function readFamilyMembersByFlat_() {
  var rows = readRawSheetMaps_(SHEET_NAMES.FAMILY_MEMBERS);
  var byFlat = {};
  for (var i = 0; i < rows.length; i++) {
    var n = rows[i].norm;
    var flatId = asString_(pickVal_(n, ["Flat_ID", "flatId"]));
    var name = asString_(pickVal_(n, ["Name"]));
    if (!flatId || !name) continue;
    if (!byFlat[flatId]) byFlat[flatId] = [];
    var fm = {
      id: asString_(pickVal_(n, ["ID"])) || "fm_row_" + (i + 2),
      name: name,
      relation: asString_(pickVal_(n, ["Relation"]), "Family"),
      age: asString_(pickVal_(n, ["Age"])),
      mobile: asString_(pickVal_(n, ["Mobile"])),
      aadhaar: asString_(pickVal_(n, ["Aadhaar"])),
    };
    attachUnmappedColumns_(fm, rows[i].raw, SHEET_HEADERS.FamilyMembers);
    byFlat[flatId].push(fm);
  }
  return byFlat;
}

function readFlats_() {
  var rows = readRawSheetMaps_(SHEET_NAMES.FLAT);
  var familyByFlat = readFamilyMembersByFlat_();
  var props = readProperties_();
  var propNameMap = {};
  for (var p = 0; p < props.length; p++) {
    if (props[p] && props[p].id) {
      propNameMap[String(props[p].id)] = String(props[p].name || "");
    }
  }
  var list = [];
  for (var i = 0; i < rows.length; i++) {
    var n = rows[i].norm;
    var id = asString_(pickVal_(n, ["ID"]));
    var flatName = asString_(pickVal_(n, ["Flat_Name", "flatName"]));
    if (!id && !flatName) continue;
    var uid = asString_(pickVal_(n, ["Unique ID", "Unique_ID", "uniqueId", "renterId"]));
    var renterName = asString_(pickVal_(n, ["Renter_Name", "renterName"]));
    var statusRaw = asString_(pickVal_(n, ["Renter_Status", "renterStatus", "Status", "status"]));
    var flatId = id || "flat_row_" + (i + 2);
    var propertyId = asString_(pickVal_(n, ["Property_ID", "propertyId"]));
    var effectiveStatus = statusRaw || (renterName ? "Active" : "Vacant");
    var isVacantOrLeft = effectiveStatus === "Vacant" || effectiveStatus === "Left" || !renterName;

    var openingDueVal = Math.max(
      0,
      asNumber_(
        pickVal_(n, [
          "Opening_Due",
          "openingDue",
          "Carried_Forward_Due",
          "Rent_in_Arrears",
          "Pending_Due",
          "Due_Amount",
          "Due",
          "carriedForwardDue",
        ]),
        0
      )
    );
    var openingAdvVal = Math.max(
      0,
      asNumber_(
        pickVal_(n, [
          "Opening_Advance",
          "openingAdvance",
          "Carried_Forward_Advance",
          "Advance_Amount",
          "Advance_Balance",
          "Advance",
          "carriedForwardAdvance",
        ]),
        0
      )
    );
    var carriedAmountVal = Math.max(
      0,
      asNumber_(pickVal_(n, ["Carried_Forward_Amount", "carriedForwardAmount"]), 0)
    );
    var carriedTypeVal = asString_(pickVal_(n, ["Carried_Forward_Type", "carriedForwardType"]));

    if (openingDueVal <= 0 && openingAdvVal <= 0 && carriedAmountVal > 0) {
      if (String(carriedTypeVal).toLowerCase() === "advance") {
        openingAdvVal = carriedAmountVal;
      } else {
        openingDueVal = carriedAmountVal;
      }
    }
    if (carriedAmountVal <= 0) {
      if (openingDueVal > 0) {
        carriedAmountVal = openingDueVal;
        carriedTypeVal = "pending_due";
      } else if (openingAdvVal > 0) {
        carriedAmountVal = openingAdvVal;
        carriedTypeVal = "advance";
      }
    }

    var shiftedFromFlatName = asString_(pickVal_(n, ["Shifted_From_Flat_Name", "shiftedFromFlatName"]));
    var shiftedFromPropName = asString_(
      pickVal_(n, ["Shifted_From_Property_Name", "shiftedFromPropertyName"])
    );
    var shiftTextVal = asString_(pickVal_(n, ["Shift_Text", "shiftText"]));

    if (isVacantOrLeft) {
      shiftTextVal = "";
      openingDueVal = 0;
      openingAdvVal = 0;
      carriedAmountVal = 0;
      carriedTypeVal = "";
    } else if (!shiftTextVal && shiftedFromFlatName) {
      var fromLabel =
        shiftedFromPropName && shiftedFromFlatName.indexOf(" - ") === -1
          ? shiftedFromPropName + " - " + shiftedFromFlatName
          : shiftedFromFlatName;
      var curPropName = propNameMap[propertyId] || "";
      var presentLabel = curPropName ? curPropName + " - " + flatName : flatName;
      shiftTextVal = "Shifted from " + fromLabel + " -> Present: " + presentLabel;
    }

    var flat = {
      id: flatId,
      propertyId: propertyId,
      flatName: flatName,
      rentAmount: asNumber_(pickVal_(n, ["Rent_Amount", "rentAmount"]), 0),
      renterName: renterName,
      uniqueId: uid,
      renterId: uid,
      aadhaarNumber: asString_(pickVal_(n, ["Aadhaar_Number", "aadhaarNumber"])),
      mobileNumber: asString_(pickVal_(n, ["Mobile_Number", "mobileNumber"])),
      altMobileNumber: asString_(pickVal_(n, ["Alt_Mobile", "altMobileNumber"])),
      address: asString_(pickVal_(n, ["Address"])),
      rentPaymentMode: normalizeRentPaymentMode_(pickVal_(n, ["Rent_Payment_Mode", "rentPaymentMode"])),
      totalFamilyMembers: asNumber_(pickVal_(n, ["Total_Family_Members", "totalFamilyMembers"]), 0),
      familyMembers: familyByFlat[flatId] || [],
      renterStatus: effectiveStatus,
      status: effectiveStatus,
      joinDate: asDateString_(pickVal_(n, ["Join_Date", "joinDate"])),
      endDate: asDateString_(pickVal_(n, ["End_Date", "endDate"])),
      renterPhotoUrl: asString_(pickVal_(n, ["Renter_Photo_URL", "Renter_Photo_Drive_Link", "renterPhotoUrl"])),
      aadhaarFrontUrl: asString_(pickVal_(n, ["Aadhaar_Front_URL", "Aadhaar_Front_Drive_Link", "aadhaarFrontUrl"])),
      aadhaarBackUrl: asString_(pickVal_(n, ["Aadhaar_Back_URL", "Aadhaar_Back_Drive_Link", "aadhaarBackUrl"])),
      pngNumber: asString_(pickVal_(n, ["PNG_No", "pngNumber"])),
      pngMeterNumber: asString_(pickVal_(n, ["PNG_Meter_No", "pngMeterNumber"])),
      pngFixedRate: asNumber_(pickVal_(n, ["PNG_Rate", "pngFixedRate"]), 0),
      waterNumber: asString_(pickVal_(n, ["Water_No", "waterNumber"])),
      waterMeterNumber: asString_(pickVal_(n, ["Water_Meter_No", "waterMeterNumber"])),
      waterFixedRate: asNumber_(pickVal_(n, ["Water_Rate", "waterFixedRate"]), 0),
      electricityMeterNumber: asString_(pickVal_(n, ["Elec_Meter_No", "electricityMeterNumber"])),
      electricityFixedRate: asNumber_(pickVal_(n, ["Elec_Rate", "electricityFixedRate"]), 0),
      bhk: {
        flatLocation: asString_(pickVal_(n, ["BHK_Flat_Location", "bhkFlatLocation"])),
        rooms: asNumber_(pickVal_(n, ["BHK_Rooms", "bhkRooms"]), 0),
        kitchen: asNumber_(pickVal_(n, ["BHK_Kitchen", "bhkKitchen"]), 0),
        bathroom: asNumber_(pickVal_(n, ["BHK_Bathroom", "bhkBathroom"]), 0),
        hall: asNumber_(pickVal_(n, ["BHK_Hall", "bhkHall"]), 0),
      },
      checklist: {
        ceilingFans: asNumber_(pickVal_(n, ["Checklist_Ceiling_Fans"]), 0),
        ledBulbsTubes: asNumber_(pickVal_(n, ["Checklist_LED_Bulbs"]), 0),
        geyserExhaust: asNumber_(pickVal_(n, ["Checklist_Geyser_Exhaust"]), 0),
        doorKeysHanded: asNumber_(pickVal_(n, ["Checklist_Door_Keys"]), 0),
        subMeterSealStatus: asString_(pickVal_(n, ["Checklist_SubMeter_Seal"]), "Not Applicable"),
        wallPaintAndTaps: asString_(
          pickVal_(n, ["Checklist_Wall_Paint_Taps"]),
          "Fresh / Good Condition"
        ),
        remarks: asString_(pickVal_(n, ["Checklist_Remarks"])),
      },
      lastElectricityReading: asNumber_(pickVal_(n, ["Last_Elec_Reading", "lastElectricityReading"]), 0),
      lastPngReading: asNumber_(pickVal_(n, ["Last_PNG_Reading", "lastPngReading"]), 0),
      lastWaterReading: asNumber_(pickVal_(n, ["Last_Water_Reading", "lastWaterReading"]), 0),
      lastReadingMonth: asString_(pickVal_(n, ["Last_Reading_Month", "lastReadingMonth"])),
      assignedAtMs: asNumber_(pickVal_(n, ["Assigned_At_Ms", "assignedAtMs"]), 0),
      balanceResetAtMs: asNumber_(pickVal_(n, ["Balance_Reset_At_Ms", "balanceResetAtMs"]), 0),
      shiftText: shiftTextVal,
      openingDue: openingDueVal,
      openingAdvance: openingAdvVal,
      due: openingDueVal,
      advance: openingAdvVal,
      carriedForwardDue: openingDueVal,
      carriedForwardAdvance: openingAdvVal,
      carriedForwardAmount: carriedAmountVal,
      carriedForwardType: carriedTypeVal,
      shiftedFromFlatId: isVacantOrLeft ? "" : asString_(pickVal_(n, ["Shifted_From_Flat_ID", "shiftedFromFlatId"])),
      shiftedFromFlatName: isVacantOrLeft ? "" : shiftedFromFlatName,
      shiftedFromPropertyName: isVacantOrLeft ? "" : shiftedFromPropName,
      shiftedDate: asDateString_(pickVal_(n, ["Shifted_Date", "shiftedDate", "Shifted_From_Date", "shiftedFromDate"])),
      shiftedToFlatId: asString_(pickVal_(n, ["Shifted_To_Flat_ID", "shiftedToFlatId"])),
      shiftedToFlatName: asString_(pickVal_(n, ["Shifted_To_Flat_Name", "shiftedToFlatName"])),
      shiftedToPropertyName: asString_(pickVal_(n, ["Shifted_To_Property_Name", "shiftedToPropertyName"])),
      leaveReason: asString_(pickVal_(n, ["Leave_Reason", "leaveReason"])),
    };
    attachUnmappedColumns_(flat, rows[i].raw, SHEET_HEADERS.Flat);
    list.push(flat);
  }
  return list;
}

function saveFlatBundle_(flat, explicitHistId) {
  upsertRowDynamic_(SHEET_NAMES.FLAT, "ID", flat.id, flatToFields_(flat));
  if (Array.isArray(flat.familyMembers)) {
    syncFamilyMembers_(flat.id, flat.familyMembers);
  }
  syncRenterHistoryFromFlat_(flat, explicitHistId);
}

function billToFields_(b) {
  var now = istIsoTimestamp_();
  var elec = b.electricity || {};
  var png = b.pngGas || {};
  var water = b.water || {};
  var fields = {
    ID: String(b.id || ""),
    Property_ID: String(b.propertyId || ""),
    Property_Name: String(b.propertyName || ""),
    Flat_ID: String(b.flatId || ""),
    Flat_Name: String(b.flatName || ""),
    "Unique ID": String(b.renterId || b.uniqueId || ""),
    Renter_Name: String(b.renterName || ""),
    Billing_Month: String(b.billingMonth || ""),
    Month_Key: String(b.billingMonthKey || ""),
    Billing_Date: String(b.billingDate || ""),
    Base_Rent: Number(b.baseRent || 0),
    Elec_Prev_Reading: Number(elec.prevReading || 0),
    Elec_Current_Reading: Number(elec.currentReading || 0),
    Elec_Units: Number(elec.units || 0),
    Elec_Rate: Number(elec.ratePerUnit || 0),
    Elec_Additional: Number(elec.additionalCharge || 0),
    Elec_Charge: Number(elec.charge || 0),
    Elec_Photo_URL: String(elec.photoUrl || ""),
    Elec_Photo_Drive_Link: String(elec.driveLink || elec.photoUrl || ""),
    PNG_Prev_Reading: Number(png.prevReading || 0),
    PNG_Current_Reading: Number(png.currentReading || 0),
    PNG_Units: Number(png.units || 0),
    PNG_Rate: Number(png.ratePerUnit || 0),
    PNG_Additional: Number(png.additionalCharge || 0),
    PNG_Charge: Number(png.charge || 0),
    PNG_Photo_URL: String(png.photoUrl || ""),
    PNG_Photo_Drive_Link: String(png.driveLink || png.photoUrl || ""),
    Water_Prev_Reading: Number(water.prevReading || 0),
    Water_Current_Reading: Number(water.currentReading || 0),
    Water_Units: Number(water.units || 0),
    Water_Rate: Number(water.ratePerUnit || 0),
    Water_Additional: Number(water.additionalCharge || 0),
    Water_Charge: Number(water.charge || 0),
    Water_Photo_URL: String(water.photoUrl || ""),
    Water_Photo_Drive_Link: String(water.driveLink || water.photoUrl || ""),
    Custom_Charge_Name: String(b.customChargeName || ""),
    Custom_Charge_Type: String(b.customChargeType || "add"),
    Custom_Charge_Amount: Number(b.customChargeAmount || 0),
    Late_Fee_Amount: Number(b.lateFeeAmount || 0),
    Net_Additional: Number(b.netAdditional || 0),
    Carry_Forward_Type: String(b.carryForwardType || "pending_due"),
    Carry_Forward_Amount: Number(b.carryForwardAmount || 0),
    Grand_Total: Number(b.grandTotalBilled || 0),
    Amount_Paid: Number(b.totalAmountPaid || 0),
    Closing_Balance: Number(b.closingBalance || 0),
    Status: String(b.status || (Number(b.closingBalance || 0) > 0 ? "Due" : "Paid")),
    Payment_Mode: String(b.paymentMode || "UPI"),
    Payment_Date: String(b.paymentDate || ""),
    Payment_Proof_URL: String(b.paymentProofUrl || ""),
    Payment_Proof_Drive_Link: String(b.paymentProofDriveLink || b.paymentProofUrl || ""),
    Notes: String(b.notes || ""),
    UPI_ID: String(b.upiId || ""),
    UPI_Display_Name: String(b.upiDisplayName || ""),
    Owner_Phone: String(b.ownerPhone || ""),
    Created_At_Ms: Number(b.createdAtMs || Date.now()),
    Locked: true,
    Updated_At: now,
    electricityFixedRate: Number(b.electricityFixedRate !== undefined ? b.electricityFixedRate : (elec.ratePerUnit || 0)),
    pngFixedRate: Number(b.pngFixedRate !== undefined ? b.pngFixedRate : (png.ratePerUnit || 0)),
    waterFixedRate: Number(b.waterFixedRate !== undefined ? b.waterFixedRate : (water.ratePerUnit || 0)),
  };
  return fields;
}

function syncBillInstallments_(billId, flatId, installments) {
  if (!billId) return;
  deleteRowsByColumnValue_(SHEET_NAMES.BILL_INSTALLMENTS, "Bill_ID", String(billId));
  if (!Array.isArray(installments) || installments.length === 0) return;
  var now = istIsoTimestamp_();
  for (var i = 0; i < installments.length; i++) {
    var inst = installments[i];
    if (!inst) continue;
    var instId = String(inst.id || "inst_" + billId + "_" + i + "_" + Date.now());
    var fields = {
      ID: instId,
      Bill_ID: String(billId),
      Flat_ID: String(flatId || ""),
      Amount: Number(inst.amount || 0),
      Mode: String(inst.mode || "UPI"),
      Date: String(inst.date || ""),
      Note: String(inst.note || ""),
      Updated_At: now,
    };
    upsertRowFixed_(SHEET_NAMES.BILL_INSTALLMENTS, "ID", instId, fields);
  }
}

function readInstallmentsByBill_() {
  var rows = readRawSheetMaps_(SHEET_NAMES.BILL_INSTALLMENTS);
  var byBill = {};
  for (var i = 0; i < rows.length; i++) {
    var n = rows[i].norm;
    var billId = asString_(pickVal_(n, ["Bill_ID", "billId"]));
    if (!billId) continue;
    if (!byBill[billId]) byBill[billId] = [];
    var inst = {
      id: asString_(pickVal_(n, ["ID"])) || "inst_row_" + (i + 2),
      amount: asNumber_(pickVal_(n, ["Amount"]), 0),
      mode: asString_(pickVal_(n, ["Mode"]), "UPI"),
      date: asDateString_(pickVal_(n, ["Date"])),
      note: asString_(pickVal_(n, ["Note"])),
    };
    attachUnmappedColumns_(inst, rows[i].raw, SHEET_HEADERS.BillInstallments);
    byBill[billId].push(inst);
  }
  return byBill;
}

function readBills_() {
  var rows = readRawSheetMaps_(SHEET_NAMES.BILLS);
  var instByBill = readInstallmentsByBill_();
  var list = [];
  for (var i = 0; i < rows.length; i++) {
    var n = rows[i].norm;
    var id = asString_(pickVal_(n, ["ID"]));
    var flatId = asString_(pickVal_(n, ["Flat_ID", "flatId"]));
    if (!id && !flatId) continue;
    var billId = id || "bill_row_" + (i + 2);
    var closingBal = asNumber_(pickVal_(n, ["Closing_Balance", "closingBalance"]), 0);
    var bill = {
      id: billId,
      propertyId: asString_(pickVal_(n, ["Property_ID", "propertyId"])),
      propertyName: asString_(pickVal_(n, ["Property_Name", "propertyName"])),
      flatId: flatId,
      flatName: asString_(pickVal_(n, ["Flat_Name", "flatName"])),
      renterId: asString_(pickVal_(n, ["Unique ID", "Unique_ID", "renterId", "uniqueId"])),
      renterName: asString_(pickVal_(n, ["Renter_Name", "renterName"])),
      billingMonth: asString_(pickVal_(n, ["Billing_Month", "billingMonth"])),
      billingMonthKey: asString_(pickVal_(n, ["Month_Key", "billingMonthKey"])),
      billingDate: asDateString_(pickVal_(n, ["Billing_Date", "billingDate"])),
      baseRent: asNumber_(pickVal_(n, ["Base_Rent", "baseRent"]), 0),
      electricity: {
        prevReading: asNumber_(pickVal_(n, ["Elec_Prev_Reading"]), 0),
        currentReading: asNumber_(pickVal_(n, ["Elec_Current_Reading"]), 0),
        units: asNumber_(pickVal_(n, ["Elec_Units"]), 0),
        ratePerUnit: asNumber_(pickVal_(n, ["Elec_Rate"]), 0),
        additionalCharge: asNumber_(pickVal_(n, ["Elec_Additional"]), 0),
        charge: asNumber_(pickVal_(n, ["Elec_Charge"]), 0),
        photoUrl: asString_(pickVal_(n, ["Elec_Photo_URL", "Elec_Photo_Drive_Link"])),
        driveLink: asString_(pickVal_(n, ["Elec_Photo_Drive_Link", "Elec_Photo_URL"])),
      },
      pngGas: {
        prevReading: asNumber_(pickVal_(n, ["PNG_Prev_Reading"]), 0),
        currentReading: asNumber_(pickVal_(n, ["PNG_Current_Reading"]), 0),
        units: asNumber_(pickVal_(n, ["PNG_Units"]), 0),
        ratePerUnit: asNumber_(pickVal_(n, ["PNG_Rate"]), 0),
        additionalCharge: asNumber_(pickVal_(n, ["PNG_Additional"]), 0),
        charge: asNumber_(pickVal_(n, ["PNG_Charge"]), 0),
        photoUrl: asString_(pickVal_(n, ["PNG_Photo_URL", "PNG_Photo_Drive_Link"])),
        driveLink: asString_(pickVal_(n, ["PNG_Photo_Drive_Link", "PNG_Photo_URL"])),
      },
      water: {
        prevReading: asNumber_(pickVal_(n, ["Water_Prev_Reading"]), 0),
        currentReading: asNumber_(pickVal_(n, ["Water_Current_Reading"]), 0),
        units: asNumber_(pickVal_(n, ["Water_Units"]), 0),
        ratePerUnit: asNumber_(pickVal_(n, ["Water_Rate"]), 0),
        additionalCharge: asNumber_(pickVal_(n, ["Water_Additional"]), 0),
        charge: asNumber_(pickVal_(n, ["Water_Charge"]), 0),
        photoUrl: asString_(pickVal_(n, ["Water_Photo_URL", "Water_Photo_Drive_Link"])),
        driveLink: asString_(pickVal_(n, ["Water_Photo_Drive_Link", "Water_Photo_URL"])),
      },
      customChargeName: asString_(pickVal_(n, ["Custom_Charge_Name"])),
      customChargeType: asString_(pickVal_(n, ["Custom_Charge_Type"]), "add"),
      customChargeAmount: asNumber_(pickVal_(n, ["Custom_Charge_Amount"]), 0),
      lateFeeAmount: asNumber_(pickVal_(n, ["Late_Fee_Amount"]), 0),
      netAdditional: asNumber_(pickVal_(n, ["Net_Additional"]), 0),
      carryForwardType: asString_(pickVal_(n, ["Carry_Forward_Type"]), "pending_due"),
      carryForwardAmount: asNumber_(pickVal_(n, ["Carry_Forward_Amount"]), 0),
      grandTotalBilled: asNumber_(pickVal_(n, ["Grand_Total", "grandTotalBilled"]), 0),
      totalAmountPaid: asNumber_(pickVal_(n, ["Amount_Paid", "totalAmountPaid"]), 0),
      closingBalance: closingBal,
      status: asString_(pickVal_(n, ["Status"]), closingBal > 0 ? "Due" : "Paid"),
      paymentMode: asString_(pickVal_(n, ["Payment_Mode", "paymentMode"]), "UPI"),
      paymentDate: asDateString_(pickVal_(n, ["Payment_Date", "paymentDate"])),
      paymentProofUrl: asString_(pickVal_(n, ["Payment_Proof_URL", "Payment_Proof_Drive_Link"])),
      paymentProofDriveLink: asString_(pickVal_(n, ["Payment_Proof_Drive_Link", "Payment_Proof_URL"])),
      installments: instByBill[billId] || [],
      notes: asString_(pickVal_(n, ["Notes"])),
      upiId: asString_(pickVal_(n, ["UPI_ID", "upiId"])),
      upiDisplayName: asString_(pickVal_(n, ["UPI_Display_Name", "upiDisplayName"])),
      ownerPhone: asString_(pickVal_(n, ["Owner_Phone", "ownerPhone"])),
      createdAtMs: asNumber_(pickVal_(n, ["Created_At_Ms", "createdAtMs"]), 0),
      electricityFixedRate: asNumber_(pickVal_(n, ["electricityFixedRate", "Elec_Fixed_Rate", "Elec_Rate"]), 0),
      pngFixedRate: asNumber_(pickVal_(n, ["pngFixedRate", "PNG_Fixed_Rate", "PNG_Rate"]), 0),
      waterFixedRate: asNumber_(pickVal_(n, ["waterFixedRate", "Water_Fixed_Rate", "Water_Rate"]), 0),
      locked: true,
    };
    list.push(bill);
  }
  return list;
}

function renterHistoryToFields_(r) {
  var now = istIsoTimestamp_();
  var uid = String(r.uniqueId || r.renterId || "");
  var statusStr = String(r.status || "Active").trim() || "Active";
  var isClosed = statusStr === "Left" || statusStr === "Shifted";
  var openDueDefined = r.openingDue !== undefined || r.carriedForwardDue !== undefined;
  var openAdvDefined = r.openingAdvance !== undefined || r.carriedForwardAdvance !== undefined;
  var openDue = isClosed
    ? 0
    : openDueDefined
    ? Math.max(0, roundShiftMoney_(r.openingDue !== undefined ? r.openingDue : r.carriedForwardDue))
    : undefined;
  var openAdv = isClosed
    ? 0
    : openAdvDefined
    ? Math.max(0, roundShiftMoney_(r.openingAdvance !== undefined ? r.openingAdvance : r.carriedForwardAdvance))
    : undefined;
  var remainingBalance = isClosed
    ? 0
    : r.remainingBalance !== undefined
    ? Number(r.remainingBalance || 0)
    : openDue !== undefined || openAdv !== undefined
    ? Number(openDue || 0) > 0
      ? Number(openDue || 0)
      : Number(openAdv || 0) > 0
      ? -Number(openAdv || 0)
      : 0
    : undefined;

  var fields = {
    ID: String(r.id || ""),
    "Unique ID": uid,
    Property_ID: String(r.propertyId || ""),
    Property_Name: String(r.propertyName || ""),
    Flat_ID: String(r.flatId || ""),
    Flat_Name: String(r.flatName || ""),
    Renter_Name: String(r.renterName || ""),
    Status: statusStr,
    Mobile_Number: String(r.mobileNumber || ""),
    Alt_Mobile: String(r.altMobileNumber || ""),
    Aadhaar_Number: String(r.aadhaarNumber || ""),
    Address: String(r.address || ""),
    Join_Date: String(r.joinDate || ""),
    End_Date: String(r.endDate || ""),
    Rent_Payment_Mode: normalizeRentPaymentMode_(r.rentPaymentMode || r.Rent_Payment_Mode),
    Total_Family_Members: Number(r.totalFamilyMembers || 1),
    Rent_Amount: Number(r.rentAmount || 0),
    Elec_Rate: Number(r.electricityFixedRate || 0),
    PNG_Rate: Number(r.pngFixedRate || 0),
    Water_Rate: Number(r.waterFixedRate || 0),
    Elec_Meter_No: String(r.electricityMeterNumber || ""),
    PNG_Meter_No: String(r.pngMeterNumber || ""),
    Water_Meter_No: String(r.waterMeterNumber || ""),
    Renter_Photo_URL: String(r.renterPhotoUrl || ""),
    Aadhaar_Front_URL: String(r.aadhaarFrontUrl || ""),
    Aadhaar_Back_URL: String(r.aadhaarBackUrl || ""),
    Updated_At: now,
  };
  if (r.leaveReason !== undefined || r.Leave_Reason !== undefined) {
    fields.Leave_Reason = String(
      r.leaveReason !== undefined ? r.leaveReason : (r.Leave_Reason || "")
    ).trim();
  }

  if (remainingBalance !== undefined) {
    fields.Remaining_Balance = remainingBalance;
  }

  if (statusStr === "Left") {
    fields.Shift_Text = "";
    fields.Opening_Due = 0;
    fields.Opening_Advance = 0;
    fields.Due = 0;
    fields.Advance = 0;
    fields.Carried_Forward_Due = 0;
    fields.Carried_Forward_Advance = 0;
    fields.Carried_Forward_Amount = 0;
    fields.Carried_Forward_Type = "";
    fields.Shifted_From_Flat_ID = "";
    fields.Shifted_From_Flat_Name = "";
    fields.Shifted_From_Property_Name = "";
    fields.Shifted_Date = "";
    fields.Shifted_To_Flat_ID = "";
    fields.Shifted_To_Flat_Name = "";
    fields.Shifted_To_Property_Name = "";
  } else if (statusStr === "Shifted") {
    fields.Opening_Due = 0;
    fields.Opening_Advance = 0;
    fields.Due = 0;
    fields.Advance = 0;
    fields.Carried_Forward_Due = 0;
    fields.Carried_Forward_Advance = 0;
    fields.Carried_Forward_Amount = 0;
    fields.Carried_Forward_Type = "";
    var targetLabel = String(r.shiftedToFlatName || "").trim();
    var targetProp = String(r.shiftedToPropertyName || "").trim();
    if (targetProp && targetLabel && targetLabel.indexOf(" - ") === -1) {
      targetLabel = targetProp + " - " + targetLabel;
    }
    if (r.shiftText !== undefined) {
      fields.Shift_Text = String(r.shiftText || "");
    } else if (targetLabel) {
      fields.Shift_Text = "Shifted to " + targetLabel;
    }
    if (r.shiftedToFlatId !== undefined) fields.Shifted_To_Flat_ID = String(r.shiftedToFlatId || "");
    if (r.shiftedToFlatName !== undefined) fields.Shifted_To_Flat_Name = String(r.shiftedToFlatName || "");
    if (r.shiftedToPropertyName !== undefined) fields.Shifted_To_Property_Name = String(r.shiftedToPropertyName || "");
    if (r.shiftedDate !== undefined) fields.Shifted_Date = String(r.shiftedDate || "");
  } else {
    if (r.shiftText !== undefined) fields.Shift_Text = String(r.shiftText || "");
    if (openDue !== undefined) {
      fields.Opening_Due = openDue;
      fields.Carried_Forward_Due = openDue;
      fields.Due = r.due !== undefined ? Math.max(0, roundShiftMoney_(r.due)) : openDue;
    } else if (r.due !== undefined) {
      fields.Due = Math.max(0, roundShiftMoney_(r.due));
    }
    if (openAdv !== undefined) {
      fields.Opening_Advance = openAdv;
      fields.Carried_Forward_Advance = openAdv;
      fields.Advance = r.advance !== undefined ? Math.max(0, roundShiftMoney_(r.advance)) : openAdv;
    } else if (r.advance !== undefined) {
      fields.Advance = Math.max(0, roundShiftMoney_(r.advance));
    }
    if (r.carriedForwardAmount !== undefined) {
      fields.Carried_Forward_Amount = Math.max(0, roundShiftMoney_(r.carriedForwardAmount));
    } else if (openDue !== undefined || openAdv !== undefined) {
      fields.Carried_Forward_Amount = Number(openDue || 0) > 0 ? Number(openDue || 0) : Number(openAdv || 0);
    }
    if (r.carriedForwardType !== undefined) {
      fields.Carried_Forward_Type = String(r.carriedForwardType || "");
    } else if (openDue !== undefined || openAdv !== undefined) {
      fields.Carried_Forward_Type =
        Number(openDue || 0) > 0 ? "pending_due" : Number(openAdv || 0) > 0 ? "advance" : "";
    }
    if (r.shiftedFromFlatId !== undefined) fields.Shifted_From_Flat_ID = String(r.shiftedFromFlatId || "");
    if (r.shiftedFromFlatName !== undefined) fields.Shifted_From_Flat_Name = String(r.shiftedFromFlatName || "");
    if (r.shiftedFromPropertyName !== undefined) fields.Shifted_From_Property_Name = String(r.shiftedFromPropertyName || "");
    if (r.shiftedDate !== undefined) fields.Shifted_Date = String(r.shiftedDate || "");
    if (r.shiftedToFlatId !== undefined) fields.Shifted_To_Flat_ID = String(r.shiftedToFlatId || "");
    if (r.shiftedToFlatName !== undefined) fields.Shifted_To_Flat_Name = String(r.shiftedToFlatName || "");
    if (r.shiftedToPropertyName !== undefined) fields.Shifted_To_Property_Name = String(r.shiftedToPropertyName || "");
  }

  return fields;
}

function readRenterHistory_() {
  var rows = readRawSheetMaps_(SHEET_NAMES.RENTER);
  var familyByHistory = readFamilyMembersByHistory_();
  var list = [];
  for (var i = 0; i < rows.length; i++) {
    var n = rows[i].norm;
    var id = asString_(pickVal_(n, ["ID"]));
    var renterName = asString_(pickVal_(n, ["Renter_Name", "renterName"]));
    if (!id && !renterName) continue;
    var uid = asString_(pickVal_(n, ["Unique ID", "Unique_ID", "uniqueId", "renterId"]));
    var statusVal = asString_(pickVal_(n, ["Status", "status"]), "Active");
    var propName = asString_(pickVal_(n, ["Property_Name", "propertyName"]));
    var flatName = asString_(pickVal_(n, ["Flat_Name", "flatName"]));

    var shiftTextVal = asString_(pickVal_(n, ["Shift_Text", "shiftText"]));
    var shiftedFromFlatId = asString_(pickVal_(n, ["Shifted_From_Flat_ID", "shiftedFromFlatId"]));
    var shiftedFromFlatName = asString_(pickVal_(n, ["Shifted_From_Flat_Name", "shiftedFromFlatName"]));
    var shiftedFromPropertyName = asString_(
      pickVal_(n, ["Shifted_From_Property_Name", "shiftedFromPropertyName"])
    );
    var shiftedDate = asDateString_(pickVal_(n, ["Shifted_Date", "shiftedDate", "Shifted_From_Date"]));
    var shiftedToFlatId = asString_(pickVal_(n, ["Shifted_To_Flat_ID", "shiftedToFlatId"]));
    var shiftedToFlatName = asString_(pickVal_(n, ["Shifted_To_Flat_Name", "shiftedToFlatName"]));
    var shiftedToPropertyName = asString_(
      pickVal_(n, ["Shifted_To_Property_Name", "shiftedToPropertyName"])
    );

    var openingDueVal = Math.max(
      0,
      asNumber_(pickVal_(n, ["Opening_Due", "openingDue", "Carried_Forward_Due", "carriedForwardDue"]), 0)
    );
    var openingAdvVal = Math.max(
      0,
      asNumber_(
        pickVal_(n, ["Opening_Advance", "openingAdvance", "Carried_Forward_Advance", "carriedForwardAdvance"]),
        0
      )
    );
    var dueVal = Math.max(0, asNumber_(pickVal_(n, ["Due", "due", "Opening_Due", "Carried_Forward_Due"]), 0));
    var advVal = Math.max(
      0,
      asNumber_(pickVal_(n, ["Advance", "advance", "Opening_Advance", "Carried_Forward_Advance"]), 0)
    );
    var carriedAmtVal = Math.max(
      0,
      asNumber_(pickVal_(n, ["Carried_Forward_Amount", "carriedForwardAmount"]), 0)
    );
    var carriedTypeVal = asString_(pickVal_(n, ["Carried_Forward_Type", "carriedForwardType"]));
    var remBalVal = asNumber_(pickVal_(n, ["Remaining_Balance", "remainingBalance"]), 0);

    if (statusVal === "Left") {
      shiftTextVal = "";
      openingDueVal = 0;
      openingAdvVal = 0;
      dueVal = 0;
      advVal = 0;
      carriedAmtVal = 0;
      carriedTypeVal = "";
      remBalVal = 0;
    } else if (statusVal === "Shifted") {
      openingDueVal = 0;
      openingAdvVal = 0;
      dueVal = 0;
      advVal = 0;
      carriedAmtVal = 0;
      carriedTypeVal = "";
      remBalVal = 0;
      if (!shiftTextVal && shiftedToFlatName) {
        var toLabel =
          shiftedToPropertyName && shiftedToFlatName.indexOf(" - ") === -1
            ? shiftedToPropertyName + " - " + shiftedToFlatName
            : shiftedToFlatName;
        shiftTextVal = "Shifted to " + toLabel;
      }
    } else {
      if (openingDueVal <= 0 && openingAdvVal <= 0 && carriedAmtVal > 0) {
        if (String(carriedTypeVal).toLowerCase() === "advance") {
          openingAdvVal = carriedAmtVal;
        } else {
          openingDueVal = carriedAmtVal;
        }
      }
      if (carriedAmtVal <= 0) {
        if (openingDueVal > 0) {
          carriedAmtVal = openingDueVal;
          carriedTypeVal = "pending_due";
        } else if (openingAdvVal > 0) {
          carriedAmtVal = openingAdvVal;
          carriedTypeVal = "advance";
        }
      }
      if (dueVal <= 0 && openingDueVal > 0 && remBalVal >= 0) dueVal = openingDueVal;
      if (advVal <= 0 && openingAdvVal > 0 && remBalVal <= 0) advVal = openingAdvVal;
      if (remBalVal === 0 && (openingDueVal > 0 || openingAdvVal > 0)) {
        remBalVal = openingDueVal > 0 ? openingDueVal : -openingAdvVal;
      }
      if (!shiftTextVal && shiftedFromFlatName) {
        var fromLbl =
          shiftedFromPropertyName && shiftedFromFlatName.indexOf(" - ") === -1
            ? shiftedFromPropertyName + " - " + shiftedFromFlatName
            : shiftedFromFlatName;
        var presLbl = propName ? propName + " - " + flatName : flatName;
        shiftTextVal = "Shifted from " + fromLbl + " -> Present: " + presLbl;
      }
    }

    var rec = {
      id: id || "hist_row_" + (i + 2),
      uniqueId: uid,
      renterId: uid,
      propertyId: asString_(pickVal_(n, ["Property_ID", "propertyId"])),
      propertyName: propName,
      flatId: asString_(pickVal_(n, ["Flat_ID", "flatId"])),
      flatName: flatName,
      renterName: renterName,
      status: statusVal,
      shiftText: shiftTextVal,
      openingDue: openingDueVal,
      openingAdvance: openingAdvVal,
      due: dueVal,
      advance: advVal,
      remainingBalance: remBalVal,
      carriedForwardDue: openingDueVal,
      carriedForwardAdvance: openingAdvVal,
      carriedForwardAmount: carriedAmtVal,
      carriedForwardType: carriedTypeVal,
      shiftedFromFlatId: statusVal === "Left" ? "" : shiftedFromFlatId,
      shiftedFromFlatName: statusVal === "Left" ? "" : shiftedFromFlatName,
      shiftedFromPropertyName: statusVal === "Left" ? "" : shiftedFromPropertyName,
      shiftedDate: statusVal === "Left" ? "" : shiftedDate,
      shiftedToFlatId: statusVal === "Left" ? "" : shiftedToFlatId,
      shiftedToFlatName: statusVal === "Left" ? "" : shiftedToFlatName,
      shiftedToPropertyName: statusVal === "Left" ? "" : shiftedToPropertyName,
      mobileNumber: asString_(pickVal_(n, ["Mobile_Number", "mobileNumber"])),
      altMobileNumber: asString_(pickVal_(n, ["Alt_Mobile", "altMobileNumber"])),
      aadhaarNumber: asString_(pickVal_(n, ["Aadhaar_Number", "aadhaarNumber"])),
      address: asString_(pickVal_(n, ["Address"])),
      joinDate: asDateString_(pickVal_(n, ["Join_Date", "joinDate"])),
      endDate: asDateString_(pickVal_(n, ["End_Date", "endDate"])),
      rentPaymentMode: normalizeRentPaymentMode_(pickVal_(n, ["Rent_Payment_Mode", "rentPaymentMode"])),
      totalFamilyMembers: asNumber_(pickVal_(n, ["Total_Family_Members"]), 1),
      rentAmount: asNumber_(pickVal_(n, ["Rent_Amount", "rentAmount"]), 0),
      electricityFixedRate: asNumber_(pickVal_(n, ["Elec_Rate", "electricityFixedRate"]), 0),
      pngFixedRate: asNumber_(pickVal_(n, ["PNG_Rate", "pngFixedRate"]), 0),
      waterFixedRate: asNumber_(pickVal_(n, ["Water_Rate", "waterFixedRate"]), 0),
      electricityMeterNumber: asString_(pickVal_(n, ["Elec_Meter_No", "electricityMeterNumber"])),
      pngMeterNumber: asString_(pickVal_(n, ["PNG_Meter_No", "pngMeterNumber"])),
      waterMeterNumber: asString_(pickVal_(n, ["Water_Meter_No", "waterMeterNumber"])),
      renterPhotoUrl: asString_(pickVal_(n, ["Renter_Photo_URL", "Renter_Photo_Drive_Link", "renterPhotoUrl"])),
      aadhaarFrontUrl: asString_(pickVal_(n, ["Aadhaar_Front_URL", "Aadhaar_Front_Drive_Link", "aadhaarFrontUrl"])),
      aadhaarBackUrl: asString_(pickVal_(n, ["Aadhaar_Back_URL", "Aadhaar_Back_Drive_Link", "aadhaarBackUrl"])),
      leaveReason: asString_(pickVal_(n, ["Leave_Reason", "leaveReason"])),
      familyMembers: familyByHistory[id || "hist_row_" + (i + 2)] || [],
    };
    list.push(rec);
  }
  return list;
}

function expenseToFields_(e) {
  var now = istIsoTimestamp_();
  return {
    ID: String(e.id || ""),
    Property_ID: String(e.propertyId || ""),
    Property_Name: String(e.propertyName || ""),
    Category: String(e.category || "Maintenance"),
    Title: String(e.title || ""),
    Amount: Number(e.amount || 0),
    Date: String(e.date || ""),
    Mode: String(e.mode || "UPI"),
    Notes: String(e.notes || ""),
    Updated_At: now,
  };
}

function readExpenses_() {
  var rows = readRawSheetMaps_(SHEET_NAMES.EXPENSES);
  var list = [];
  for (var i = 0; i < rows.length; i++) {
    var n = rows[i].norm;
    var id = asString_(pickVal_(n, ["ID"]));
    var title = asString_(pickVal_(n, ["Title"]));
    if (!id && !title) continue;
    var exp = {
      id: id || "exp_row_" + (i + 2),
      propertyId: asString_(pickVal_(n, ["Property_ID", "propertyId"])),
      propertyName: asString_(pickVal_(n, ["Property_Name", "propertyName"])),
      category: asString_(pickVal_(n, ["Category"]), "Maintenance"),
      title: title,
      amount: asNumber_(pickVal_(n, ["Amount"]), 0),
      date: asDateString_(pickVal_(n, ["Date"])),
      mode: asString_(pickVal_(n, ["Mode"]), "UPI"),
      notes: asString_(pickVal_(n, ["Notes"])),
    };
    list.push(exp);
  }
  return list;
}

function messageToFields_(m) {
  var now = istIsoTimestamp_();
  var isUnread = m.unread !== undefined ? Boolean(m.unread) : m.read !== undefined ? !Boolean(m.read) : false;
  return {
    ID: String(m.id || ""),
    Property_ID: String(m.propertyId || ""),
    Flat_ID: String(m.flatId || ""),
    Flat_Label: String(m.flatLabel || ""),
    Renter_Name: String(m.renterName || ""),
    Sender: String(m.sender || "admin"),
    Text: String(m.text || ""),
    Timestamp: String(m.timestamp || now),
    Read: !isUnread,
    Unread: isUnread,
    Updated_At: now,
  };
}

function readMessages_() {
  var rows = readRawSheetMaps_(SHEET_NAMES.MESSAGES);
  var list = [];
  for (var i = 0; i < rows.length; i++) {
    var n = rows[i].norm;
    var id = asString_(pickVal_(n, ["ID"]));
    var text = asString_(pickVal_(n, ["Text"]));
    if (!id && !text) continue;
    var unreadVal = pickVal_(n, ["Unread"]);
    var readVal = pickVal_(n, ["Read"]);
    var unread = !isCellEmpty_(unreadVal)
      ? asBool_(unreadVal, false)
      : !isCellEmpty_(readVal)
      ? !asBool_(readVal, true)
      : false;
    var msg = {
      id: id || "msg_row_" + (i + 2),
      propertyId: asString_(pickVal_(n, ["Property_ID", "propertyId"])),
      flatId: asString_(pickVal_(n, ["Flat_ID", "flatId"])),
      flatLabel: asString_(pickVal_(n, ["Flat_Label", "flatLabel"])),
      renterName: asString_(pickVal_(n, ["Renter_Name", "renterName"])),
      sender: asString_(pickVal_(n, ["Sender"]), "admin"),
      text: text,
      timestamp: asIsoString_(pickVal_(n, ["Timestamp"])),
      read: !unread,
      unread: unread,
    };
    attachUnmappedColumns_(msg, rows[i].raw, SHEET_HEADERS.Messages);
    list.push(msg);
  }
  return list;
}

function markAllMessagesReadInSheet_() {
  var messages = readMessages_();
  for (var i = 0; i < messages.length; i++) {
    if (messages[i].unread || !messages[i].read) {
      messages[i].unread = false;
      messages[i].read = true;
      upsertRowDynamic_(SHEET_NAMES.MESSAGES, "ID", messages[i].id, messageToFields_(messages[i]));
    }
  }
}

/* ============================================================================
 * WORKSPACE AGGREGATOR & DOMAIN HELPERS
 * ========================================================================== */

function getFullWorkspace_() {
  return {
    properties: readProperties_(),
    flats: readFlats_(),
    bills: readBills_(),
    renterHistory: readRenterHistory_(),
    expenses: readExpenses_(),
    messages: readMessages_(),
    notifications: [],
    usedUniqueIds: collectAllUsedUniqueIds_(),
    usedUniqueIdRecords: readUsedUniqueIdRecords_(),
  };
}

function normalizeUniqueId_(raw) {
  if (raw === null || raw === undefined) return "";
  return String(raw).replace(/\D/g, "").trim();
}

function normalizeAadhaarDigits_(raw) {
  if (raw === null || raw === undefined) return "";
  return String(raw).replace(/\D/g, "").slice(0, 12);
}

function formatAadhaarNumber_(raw) {
  var digits = normalizeAadhaarDigits_(raw);
  if (digits.length <= 4) return digits;
  if (digits.length <= 8) return digits.slice(0, 4) + "-" + digits.slice(4);
  return digits.slice(0, 4) + "-" + digits.slice(4, 8) + "-" + digits.slice(8);
}

function readUsedUniqueIdRecords_() {
  var rows = readRawSheetMaps_(SHEET_NAMES.USED_UNIQUE_IDS);
  var list = [];
  for (var i = 0; i < rows.length; i++) {
    var n = rows[i].norm;
    var uid = normalizeUniqueId_(pickVal_(n, ["Unique ID", "Unique_ID", "uniqueId", "ID"]));
    if (!uid) continue;
    list.push({
      uniqueId: uid,
      renterName: asString_(pickVal_(n, ["Renter_Name", "renterName", "Name"])),
      aadhaarNumber: formatAadhaarNumber_(pickVal_(n, ["Aadhaar_Number", "aadhaarNumber", "Aadhaar"])),
      propertyName: asString_(pickVal_(n, ["Property_Name", "propertyName"])),
      flatName: asString_(pickVal_(n, ["Flat_Name", "flatName"])),
      registeredAt: asString_(pickVal_(n, ["Registered_At", "registeredAt"])),
    });
  }
  return list;
}

function lookupRenterByAadhaarInSheets_(rawAadhaar) {
  var targetDigits = normalizeAadhaarDigits_(rawAadhaar);
  if (targetDigits.length !== 12) {
    return { ok: true, found: false, aadhaarNumber: formatAadhaarNumber_(targetDigits) };
  }
  var formatted = formatAadhaarNumber_(targetDigits);
  var props = readProperties_();
  var propMap = {};
  for (var p = 0; p < props.length; p++) {
    if (props[p] && props[p].id) propMap[String(props[p].id)] = String(props[p].name || "");
  }

  var flats = readFlats_();
  var history = readRenterHistory_();
  var usedRecords = readUsedUniqueIdRecords_();

  var isFlatActive = function (f) {
    return Boolean(f && String(f.renterName || "").trim()) && String(f.renterStatus || "").toLowerCase() !== "left";
  };

  var findActiveFlat = function (uid) {
    var uidClean = normalizeUniqueId_(uid);
    for (var i = 0; i < flats.length; i++) {
      var f = flats[i];
      if (!isFlatActive(f)) continue;
      if (normalizeAadhaarDigits_(f.aadhaarNumber) === targetDigits) return f;
      if (uidClean && normalizeUniqueId_(f.uniqueId || f.renterId) === uidClean) return f;
    }
    return null;
  };

  // 1. Active flat match
  for (var i = 0; i < flats.length; i++) {
    var fl = flats[i];
    var flUid = String(fl.uniqueId || fl.renterId || "").trim();
    if (isFlatActive(fl) && flUid && normalizeAadhaarDigits_(fl.aadhaarNumber) === targetDigits) {
      return {
        ok: true,
        found: true,
        source: "flat",
        uniqueId: flUid,
        renterName: String(fl.renterName || "").trim(),
        aadhaarNumber: formatted,
        isActiveOnFlat: true,
        activeFlatName: String(fl.flatName || "").trim(),
        activePropertyName: propMap[String(fl.propertyId || "")] || "",
        mobileNumber: String(fl.mobileNumber || "").trim(),
        altMobileNumber: String(fl.altMobileNumber || "").trim(),
        address: String(fl.address || "").trim(),
        renterPhotoUrl: String(fl.renterPhotoUrl || "").trim(),
        aadhaarFrontUrl: String(fl.aadhaarFrontUrl || "").trim(),
        aadhaarBackUrl: String(fl.aadhaarBackUrl || "").trim(),
      };
    }
  }

  // 2. Renter history match (latest row first)
  for (var h = history.length - 1; h >= 0; h--) {
    var rec = history[h];
    var hUid = String(rec.uniqueId || rec.renterId || "").trim();
    if (hUid && normalizeAadhaarDigits_(rec.aadhaarNumber) === targetDigits) {
      var act = findActiveFlat(hUid);
      return {
        ok: true,
        found: true,
        source: "renterHistory",
        uniqueId: hUid,
        renterName: String(rec.renterName || "").trim(),
        aadhaarNumber: formatted,
        isActiveOnFlat: Boolean(act),
        activeFlatName: act ? String(act.flatName || "").trim() : "",
        activePropertyName: act ? propMap[String(act.propertyId || "")] || "" : "",
        mobileNumber: String(rec.mobileNumber || "").trim(),
        altMobileNumber: String(rec.altMobileNumber || "").trim(),
        address: String(rec.address || "").trim(),
        renterPhotoUrl: String(rec.renterPhotoUrl || "").trim(),
        aadhaarFrontUrl: String(rec.aadhaarFrontUrl || "").trim(),
        aadhaarBackUrl: String(rec.aadhaarBackUrl || "").trim(),
      };
    }
  }

  // 3. Any flat row (e.g. Left status)
  for (var j = 0; j < flats.length; j++) {
    var fl2 = flats[j];
    var fl2Uid = String(fl2.uniqueId || fl2.renterId || "").trim();
    if (fl2Uid && normalizeAadhaarDigits_(fl2.aadhaarNumber) === targetDigits) {
      return {
        ok: true,
        found: true,
        source: "flat",
        uniqueId: fl2Uid,
        renterName: String(fl2.renterName || "").trim(),
        aadhaarNumber: formatted,
        isActiveOnFlat: isFlatActive(fl2),
        activeFlatName: isFlatActive(fl2) ? String(fl2.flatName || "").trim() : "",
        activePropertyName: isFlatActive(fl2) ? propMap[String(fl2.propertyId || "")] || "" : "",
        mobileNumber: String(fl2.mobileNumber || "").trim(),
        altMobileNumber: String(fl2.altMobileNumber || "").trim(),
        address: String(fl2.address || "").trim(),
        renterPhotoUrl: String(fl2.renterPhotoUrl || "").trim(),
        aadhaarFrontUrl: String(fl2.aadhaarFrontUrl || "").trim(),
        aadhaarBackUrl: String(fl2.aadhaarBackUrl || "").trim(),
      };
    }
  }

  // 4. UsedUniqueIDs permanent registry
  for (var u = usedRecords.length - 1; u >= 0; u--) {
    var ur = usedRecords[u];
    if (ur.uniqueId && normalizeAadhaarDigits_(ur.aadhaarNumber) === targetDigits) {
      var actU = findActiveFlat(ur.uniqueId);
      return {
        ok: true,
        found: true,
        source: "usedUniqueIds",
        uniqueId: ur.uniqueId,
        renterName: String(ur.renterName || "").trim(),
        aadhaarNumber: formatted,
        isActiveOnFlat: Boolean(actU),
        activeFlatName: actU ? String(actU.flatName || "").trim() : "",
        activePropertyName: actU ? propMap[String(actU.propertyId || "")] || "" : "",
        mobileNumber: "",
        altMobileNumber: "",
        address: "",
        renterPhotoUrl: "",
        aadhaarFrontUrl: "",
        aadhaarBackUrl: "",
      };
    }
  }

  return { ok: true, found: false, aadhaarNumber: formatted };
}

function isUniqueIdOwnedByAadhaarInSheets_(rawUniqueId, rawAadhaar) {
  var targetUid = normalizeUniqueId_(rawUniqueId);
  var targetDigits = normalizeAadhaarDigits_(rawAadhaar);
  if (!targetUid || targetDigits.length !== 12) return false;
  var lookup = lookupRenterByAadhaarInSheets_(targetDigits);
  return Boolean(lookup && lookup.found && normalizeUniqueId_(lookup.uniqueId) === targetUid);
}

function syncAadhaarAcrossSheetsForUniqueId_(uniqueId, rawAadhaar, renterName, propertyName, flatName) {
  var cleanUid = normalizeUniqueId_(uniqueId);
  if (!cleanUid) return;
  var formatted = formatAadhaarNumber_(rawAadhaar || "");

  // 1. Update UsedUniqueIDs row mapped to this permanent Unique ID
  var usedFields = {
    "Unique ID": cleanUid,
    Aadhaar_Number: formatted,
  };
  if (renterName) usedFields.Renter_Name = String(renterName);
  if (propertyName) usedFields.Property_Name = String(propertyName);
  if (flatName) usedFields.Flat_Name = String(flatName);
  upsertRowDynamic_(SHEET_NAMES.USED_UNIQUE_IDS, "Unique ID", cleanUid, usedFields);

  // 2. Sync Aadhaar_Number ONLY onto Active rows sharing this Unique ID (never overwrite archived Left/Shifted stays)
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var renterSheet = ss.getSheetByName(SHEET_NAMES.RENTER);
  if (renterSheet && renterSheet.getLastRow() >= 2) {
    var headers = readHeaders_(renterSheet);
    var uidColIdx = findHeaderIndex_(headers, "Unique ID");
    var statusColIdx = findHeaderIndex_(headers, "Status");
    var aadhaarColIdx = findHeaderIndex_(headers, "Aadhaar_Number");
    var updColIdx = findHeaderIndex_(headers, "Updated_At");
    if (uidColIdx !== -1 && aadhaarColIdx !== -1) {
      var lastRow = renterSheet.getLastRow();
      var values = renterSheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
      var nowTs = istIsoTimestamp_();
      for (var r = 0; r < values.length; r++) {
        if (isRowEmpty_(values[r])) continue;
        var rowSt = statusColIdx !== -1 ? String(values[r][statusColIdx] || "").trim().toLowerCase() : "active";
        if (rowSt === "left" || rowSt === "shifted") continue;
        if (normalizeUniqueId_(values[r][uidColIdx]) === cleanUid) {
          renterSheet.getRange(r + 2, aadhaarColIdx + 1).setValue(formatted);
          if (updColIdx !== -1) {
            renterSheet.getRange(r + 2, updColIdx + 1).setValue(nowTs);
          }
        }
      }
    }
  }
}

function collectAllUsedUniqueIds_() {
  var seen = {};
  var list = [];
  var addId = function (val) {
    var clean = normalizeUniqueId_(val);
    if (clean && !seen[clean]) {
      seen[clean] = true;
      list.push(clean);
    }
  };

  var usedRows = readRawSheetMaps_(SHEET_NAMES.USED_UNIQUE_IDS);
  for (var u = 0; u < usedRows.length; u++) {
    addId(pickVal_(usedRows[u].norm, ["Unique ID", "Unique_ID", "uniqueId", "ID"]));
  }

  var histRows = readRawSheetMaps_(SHEET_NAMES.RENTER);
  for (var h = 0; h < histRows.length; h++) {
    addId(pickVal_(histRows[h].norm, ["Unique ID", "Unique_ID", "uniqueId", "renterId"]));
  }

  var flatRows = readRawSheetMaps_(SHEET_NAMES.FLAT);
  for (var f = 0; f < flatRows.length; f++) {
    addId(pickVal_(flatRows[f].norm, ["Unique ID", "Unique_ID", "uniqueId", "renterId"]));
  }

  return list;
}

function isUniqueIdTakenInSheets_(rawUniqueId) {
  var target = normalizeUniqueId_(rawUniqueId);
  if (!target) return false;
  var used = collectAllUsedUniqueIds_();
  for (var i = 0; i < used.length; i++) {
    if (used[i] === target) return true;
  }
  return false;
}

/**
 * Generates a sequential, non-repeating numeric Unique ID (e.g. 101, 102...)
 * using PropertiesService and live Google Sheet duplicate checks.
 * MUST be invoked inside LockService (withScriptLock_).
 */
function generateNextSequentialUniqueIdLocked_() {
  var props = PropertiesService.getScriptProperties();
  var rawLast = props.getProperty(AUTO_RENTER_UNIQUE_ID_PROP_KEY);
  var propLastNum = parseInt(String(rawLast || "").replace(/\D/g, ""), 10);
  if (!isFinite(propLastNum) || propLastNum < AUTO_RENTER_UNIQUE_ID_BASE) {
    propLastNum = AUTO_RENTER_UNIQUE_ID_BASE;
  }

  var usedIds = collectAllUsedUniqueIds_();
  var usedSet = {};
  var maxSheetNum = AUTO_RENTER_UNIQUE_ID_BASE;
  for (var i = 0; i < usedIds.length; i++) {
    var clean = normalizeUniqueId_(usedIds[i]);
    if (!clean) continue;
    usedSet[clean] = true;
    var parsed = parseInt(clean, 10);
    if (isFinite(parsed) && parsed > maxSheetNum && parsed < 1000000) {
      maxSheetNum = parsed;
    }
  }

  var nextNum = Math.max(propLastNum, maxSheetNum) + 1;
  while (usedSet[String(nextNum)] || isUniqueIdTakenInSheets_(String(nextNum))) {
    nextNum += 1;
  }
  var nextUid = String(nextNum);
  props.setProperty(AUTO_RENTER_UNIQUE_ID_PROP_KEY, nextUid);
  return nextUid;
}

function checkUniqueIdAvailabilityInSheets_(rawUniqueId) {
  var clean = normalizeUniqueId_(rawUniqueId);
  if (!clean) {
    return {
      ok: true,
      available: false,
      taken: false,
      uniqueId: "",
      message: "Please enter digits for the Unique ID.",
    };
  }
  var taken = isUniqueIdTakenInSheets_(clean);
  return {
    ok: true,
    available: !taken,
    taken: taken,
    uniqueId: clean,
    message: taken
      ? "This Unique ID is already taken. Only one account is allowed per lifetime."
      : "This Unique ID is available.",
  };
}

function recordUsedUniqueId_(uniqueId, flat, propertyName) {
  var clean = normalizeUniqueId_(uniqueId);
  if (!clean) return;
  var fields = {
    "Unique ID": clean,
    Renter_Name: flat ? String(flat.renterName || "") : "",
    Property_Name: String(propertyName || (flat ? flat.propertyName : "") || ""),
    Flat_Name: flat ? String(flat.flatName || "") : "",
    Registered_At: istIsoTimestamp_(),
  };
  if (flat && flat.aadhaarNumber !== undefined) {
    fields.Aadhaar_Number = formatAadhaarNumber_(flat.aadhaarNumber);
  }
  upsertRowDynamic_(SHEET_NAMES.USED_UNIQUE_IDS, "Unique ID", clean, fields);
}

function resolveHistoryRowIdForActiveFlat_(flat, uid, explicitHistId) {
  var cleanExplicit = String(explicitHistId || (flat && (flat.activeHistoryId || flat.historyRecordId)) || "").trim();
  if (cleanExplicit && cleanExplicit.indexOf("live_") !== 0 && cleanExplicit.indexOf("active_") !== 0) {
    return cleanExplicit;
  }
  var defaultId = "hist_" + flat.id + "_" + uid;
  var existingRows = [];
  try {
    existingRows = readRenterHistory_();
  } catch (e) {
    existingRows = [];
  }
  var existingIdSet = {};
  var defaultRowStatus = "";
  var matchingActiveId = "";
  for (var i = 0; i < existingRows.length; i++) {
    var rec = existingRows[i];
    if (!rec) continue;
    var rId = String(rec.id || "").trim();
    if (rId) existingIdSet[rId] = true;
    var rStatus = String(rec.status || "").trim().toLowerCase();
    if (rId === defaultId) defaultRowStatus = rStatus;
    var rUid = normalizeUniqueId_(rec.uniqueId || rec.renterId) || String(rec.uniqueId || rec.renterId || "").trim();
    var targetUid = normalizeUniqueId_(uid) || String(uid || "").trim();
    if (
      String(rec.flatId || "") === String(flat.id || "") &&
      rStatus === "active" &&
      targetUid &&
      rUid === targetUid
    ) {
      matchingActiveId = rId;
    }
  }
  if (matchingActiveId) return matchingActiveId;
  if (!existingIdSet[defaultId] || defaultRowStatus === "active") return defaultId;
  // Never overwrite an older Left/Shifted stay row that already uses hist_<flatId>_<uid>
  var candidate = defaultId + "_" + Date.now();
  var suffix = 1;
  while (existingIdSet[candidate]) {
    candidate = defaultId + "_" + Date.now() + "_" + (suffix++);
  }
  return candidate;
}

function syncRenterHistoryFromFlat_(flat, explicitHistId) {
  var uid = String((flat && (flat.uniqueId || flat.renterId)) || "").trim();
  if (!flat || !uid || !String(flat.renterName || "").trim()) return;
  var statusVal = String(flat.renterStatus || flat.status || "Active").trim() || "Active";
  var histId = resolveHistoryRowIdForActiveFlat_(flat, uid, explicitHistId);
  var record = {
    id: histId,
    renterId: uid,
    uniqueId: uid,
    propertyId: flat.propertyId || "",
    flatId: flat.id,
    flatName: flat.flatName || "",
    propertyName: flat.propertyName || "",
    renterName: flat.renterName,
    status: statusVal,
    mobileNumber: flat.mobileNumber || "",
    altMobileNumber: flat.altMobileNumber || "",
    aadhaarNumber: flat.aadhaarNumber || "",
    address: flat.address || "",
    joinDate: flat.joinDate || "",
    endDate: flat.endDate || "",
    rentPaymentMode: flat.rentPaymentMode || "Advance",
    totalFamilyMembers: flat.totalFamilyMembers || 1,
    renterPhotoUrl: flat.renterPhotoUrl || "",
    aadhaarFrontUrl: flat.aadhaarFrontUrl || "",
    aadhaarBackUrl: flat.aadhaarBackUrl || "",
    rentAmount: flat.rentAmount || 0,
    electricityFixedRate: flat.electricityFixedRate || 0,
    pngFixedRate: flat.pngFixedRate || 0,
    waterFixedRate: flat.waterFixedRate || 0,
    electricityMeterNumber: flat.electricityMeterNumber || "",
    pngMeterNumber: flat.pngMeterNumber || "",
    waterMeterNumber: flat.waterMeterNumber || "",
    familyMembers: Array.isArray(flat.familyMembers) ? flat.familyMembers : undefined,
  };
  if (statusVal === "Left") {
    record.shiftText = "";
    record.openingDue = 0;
    record.openingAdvance = 0;
    record.due = 0;
    record.advance = 0;
    record.remainingBalance = 0;
  } else {
    if (flat.shiftText !== undefined) record.shiftText = flat.shiftText;
    if (flat.openingDue !== undefined) record.openingDue = flat.openingDue;
    if (flat.openingAdvance !== undefined) record.openingAdvance = flat.openingAdvance;
    if (flat.carriedForwardDue !== undefined) record.carriedForwardDue = flat.carriedForwardDue;
    if (flat.carriedForwardAdvance !== undefined) record.carriedForwardAdvance = flat.carriedForwardAdvance;
    if (flat.carriedForwardAmount !== undefined) record.carriedForwardAmount = flat.carriedForwardAmount;
    if (flat.carriedForwardType !== undefined) record.carriedForwardType = flat.carriedForwardType;
    if (flat.shiftedFromFlatId !== undefined) record.shiftedFromFlatId = flat.shiftedFromFlatId;
    if (flat.shiftedFromFlatName !== undefined) record.shiftedFromFlatName = flat.shiftedFromFlatName;
    if (flat.shiftedFromPropertyName !== undefined) record.shiftedFromPropertyName = flat.shiftedFromPropertyName;
    if (flat.shiftedDate !== undefined) record.shiftedDate = flat.shiftedDate;
  }
  if (flat.leaveReason !== undefined) {
    record.leaveReason = String(flat.leaveReason || "").trim();
  }
  upsertRowDynamic_(SHEET_NAMES.RENTER, "ID", histId, renterHistoryToFields_(record));
  if (Array.isArray(flat.familyMembers)) {
    syncRenterHistoryFamilyMembers_(histId, uid, flat.familyMembers);
  }
}

function saveRenterLeaveReasonLocked_(body) {
  var src = body && typeof body === "object" ? body : {};
  var recObj = src.record && typeof src.record === "object" ? src.record : {};
  var recordId = String(src.id || src.recordId || recObj.id || "").trim();
  var rawUid = String(src.uniqueId || src.renterId || recObj.uniqueId || recObj.renterId || "").trim();
  var normUid = normalizeUniqueId_(rawUid) || rawUid;
  var flatId = String(src.flatId || recObj.flatId || "").trim();
  var leaveReason = String(
    src.leaveReason !== undefined
      ? src.leaveReason
      : (src.reason !== undefined ? src.reason : (recObj.leaveReason || ""))
  ).trim();

  if (!recordId && !normUid) {
    return { ok: false, error: "Missing renter ID or Unique ID." };
  }

  var now = istIsoTimestamp_();
  var renterSheet = getOrCreateSheet_(SHEET_NAMES.RENTER);
  ensureSheetColumnsByHeader_(renterSheet, SHEET_HEADERS.Renter || []);
  var headers = getFixedWritableHeaders_(renterSheet, SHEET_NAMES.RENTER);
  var idColIdx = findHeaderIndex_(headers, "ID");
  var uidColIdx = findHeaderIndex_(headers, "Unique ID");
  var flatColIdx = findHeaderIndex_(headers, "Flat_ID");
  var statusColIdx = findHeaderIndex_(headers, "Status");
  var reasonColIdx = findHeaderIndex_(headers, "Leave_Reason");
  var updatedAtColIdx = findHeaderIndex_(headers, "Updated_At");
  var lastRow = renterSheet.getLastRow();
  var totalCols = headers.length;
  var updatedRows = 0;
  var isLiveSyntheticReq =
    recordId.indexOf("live_") === 0 || recordId.indexOf("active_") === 0;
  var exactIdOnly = Boolean(src.exactIdOnly === true || (recordId && !isLiveSyntheticReq));

  if (lastRow >= 2 && totalCols > 0 && reasonColIdx !== -1) {
    var allRows = renterSheet.getRange(2, 1, lastRow - 1, totalCols).getValues();
    for (var i = 0; i < allRows.length; i++) {
      var row = allRows[i];
      if (isRowEmpty_(row)) continue;
      var rowId = idColIdx !== -1 ? String(row[idColIdx] || "").trim() : "";
      var rowUidRaw = uidColIdx !== -1 ? String(row[uidColIdx] || "").trim() : "";
      var rowUid = normalizeUniqueId_(rowUidRaw) || rowUidRaw;
      var rowFlatId = flatColIdx !== -1 ? String(row[flatColIdx] || "").trim() : "";
      var rowStatusLower = statusColIdx !== -1 ? String(row[statusColIdx] || "").trim().toLowerCase() : "active";

      // Strict stay isolation: when targeting a concrete stay ID, NEVER touch any other stay sharing the same Unique ID
      var matchesById = Boolean(recordId && rowId && rowId === recordId);
      var matchesByUidAndFlat = Boolean(
        !exactIdOnly &&
        normUid &&
        rowUid &&
        rowUid.toUpperCase() === normUid.toUpperCase() &&
        (!flatId || !rowFlatId || rowFlatId === flatId) &&
        (!isLiveSyntheticReq || rowStatusLower === "active")
      );

      if (matchesById || matchesByUidAndFlat) {
        var sheetRowNum = i + 2;
        renterSheet.getRange(sheetRowNum, reasonColIdx + 1).setValue(leaveReason);
        if (updatedAtColIdx !== -1) {
          renterSheet.getRange(sheetRowNum, updatedAtColIdx + 1).setValue(now);
        }
        updatedRows++;
      }
    }
  }

  var isLiveSynthetic =
    recordId.indexOf("live_") === 0 || recordId.indexOf("active_") === 0;
  var resolvedId =
    recordId && !isLiveSynthetic
      ? recordId
      : (flatId && normUid
          ? "hist_" + flatId + "_" + normUid
          : (recordId || ("hist_" + Date.now())));

  if (updatedRows === 0) {
    var payloadRecord = {};
    var k;
    for (k in recObj) {
      if (Object.prototype.hasOwnProperty.call(recObj, k)) {
        payloadRecord[k] = recObj[k];
      }
    }
    payloadRecord.id = resolvedId;
    payloadRecord.uniqueId = normUid;
    payloadRecord.renterId = normUid;
    if (flatId) payloadRecord.flatId = flatId;
    payloadRecord.leaveReason = leaveReason;
    upsertRowFixed_(
      SHEET_NAMES.RENTER,
      "ID",
      resolvedId,
      renterHistoryToFields_(payloadRecord)
    );
    updatedRows = 1;
  }

  var targetStatusLower = String(src.targetStatus || recObj.status || "").trim().toLowerCase();
  var canTouchFlat = Boolean(flatId && (isLiveSyntheticReq || src.updateFlat === true || targetStatusLower === "active"));
  if (canTouchFlat) {
    var flatSheet = getOrCreateSheet_(SHEET_NAMES.FLAT);
    ensureSheetColumnsByHeader_(flatSheet, SHEET_HEADERS.Flat || []);
    var flatHeaders = getFixedWritableHeaders_(flatSheet, SHEET_NAMES.FLAT);
    var flatIdCol = findHeaderIndex_(flatHeaders, "ID");
    var flatUidCol = findHeaderIndex_(flatHeaders, "Unique ID");
    var flatReasonCol = findHeaderIndex_(flatHeaders, "Leave_Reason");
    var flatUpdatedCol = findHeaderIndex_(flatHeaders, "Updated_At");
    var flatLastRow = flatSheet.getLastRow();
    if (flatLastRow >= 2 && flatIdCol !== -1 && flatReasonCol !== -1) {
      var flatVals = flatSheet.getRange(2, 1, flatLastRow - 1, flatHeaders.length).getValues();
      for (var j = 0; j < flatVals.length; j++) {
        var fRow = flatVals[j];
        if (isRowEmpty_(fRow)) continue;
        var fId = String(fRow[flatIdCol] || "").trim();
        if (fId !== flatId) continue;
        var fUidRaw = flatUidCol !== -1 ? String(fRow[flatUidCol] || "").trim() : "";
        var fUid = normalizeUniqueId_(fUidRaw) || fUidRaw;
        if (!normUid || (fUid && fUid.toUpperCase() === normUid.toUpperCase()) || src.updateFlat === true) {
          flatSheet.getRange(j + 2, flatReasonCol + 1).setValue(leaveReason);
          if (flatUpdatedCol !== -1) {
            flatSheet.getRange(j + 2, flatUpdatedCol + 1).setValue(now);
          }
        }
      }
    }
  }

  return {
    ok: true,
    id: resolvedId,
    uniqueId: normUid,
    flatId: flatId,
    leaveReason: leaveReason,
    updatedRows: updatedRows,
    savedToSheets: true,
  };
}

function saveFamilyMembersLocked_(body) {
  var src = body && typeof body === "object" ? body : {};
  var flatId = String(src.flatId || (src.flat && src.flat.id) || "").trim();
  if (!flatId) {
    return { ok: false, error: "Missing flatId for family members update." };
  }

  var rawList = Array.isArray(src.familyMembers) ? src.familyMembers : [];
  var cleanMembers = [];
  for (var i = 0; i < rawList.length; i++) {
    var m = rawList[i];
    if (!m || typeof m !== "object") continue;
    var name = String(m.name || "").trim();
    if (!name) continue;
    cleanMembers.push({
      id: String(m.id || "fm_" + flatId + "_" + i + "_" + Date.now()).trim(),
      name: name,
      relation: String(m.relation || "").trim() || "Family",
      age: String(m.age || "").trim(),
      mobile: String(m.mobile || "").trim(),
      aadhaar: String(m.aadhaar || "").trim(),
    });
  }

  var totalCount = Math.max(
    cleanMembers.length + 1,
    Number(src.totalFamilyMembers) || 0,
    1
  );

  syncFamilyMembers_(flatId, cleanMembers);

  var now = istIsoTimestamp_();
  var flatSheet = getOrCreateSheet_(SHEET_NAMES.FLAT);
  ensureSheetColumnsByHeader_(flatSheet, SHEET_HEADERS.Flat || []);
  var flatHeaders = getFixedWritableHeaders_(flatSheet, SHEET_NAMES.FLAT);
  var flatIdCol = findHeaderIndex_(flatHeaders, "ID");
  var flatFamCol = findHeaderIndex_(flatHeaders, "Total_Family_Members");
  var flatUpdatedCol = findHeaderIndex_(flatHeaders, "Updated_At");
  var flatLastRow = flatSheet.getLastRow();
  if (flatLastRow >= 2 && flatIdCol !== -1 && flatFamCol !== -1) {
    var flatVals = flatSheet.getRange(2, 1, flatLastRow - 1, flatHeaders.length).getValues();
    for (var f = 0; f < flatVals.length; f++) {
      if (isRowEmpty_(flatVals[f])) continue;
      if (String(flatVals[f][flatIdCol] || "").trim() !== flatId) continue;
      flatSheet.getRange(f + 2, flatFamCol + 1).setValue(totalCount);
      if (flatUpdatedCol !== -1) {
        flatSheet.getRange(f + 2, flatUpdatedCol + 1).setValue(now);
      }
      break;
    }
  }

  var renterSheet = getOrCreateSheet_(SHEET_NAMES.RENTER);
  ensureSheetColumnsByHeader_(renterSheet, SHEET_HEADERS.Renter || []);
  var renterHeaders = getFixedWritableHeaders_(renterSheet, SHEET_NAMES.RENTER);
  var rFlatCol = findHeaderIndex_(renterHeaders, "Flat_ID");
  var rStatusCol = findHeaderIndex_(renterHeaders, "Status");
  var rIdCol = findHeaderIndex_(renterHeaders, "ID");
  var rUidCol = findHeaderIndex_(renterHeaders, "Unique ID");
  var rFamCol = findHeaderIndex_(renterHeaders, "Total_Family_Members");
  var rUpdatedCol = findHeaderIndex_(renterHeaders, "Updated_At");
  var rLastRow = renterSheet.getLastRow();
  if (rLastRow >= 2 && rFlatCol !== -1) {
    var renterVals = renterSheet.getRange(2, 1, rLastRow - 1, renterHeaders.length).getValues();
    for (var r = 0; r < renterVals.length; r++) {
      if (isRowEmpty_(renterVals[r])) continue;
      if (String(renterVals[r][rFlatCol] || "").trim() !== flatId) continue;
      var stVal = rStatusCol !== -1 ? String(renterVals[r][rStatusCol] || "").trim() : "Active";
      if (stVal && stVal !== "Active") continue;
      if (rFamCol !== -1) renterSheet.getRange(r + 2, rFamCol + 1).setValue(totalCount);
      if (rUpdatedCol !== -1) {
        renterSheet.getRange(r + 2, rUpdatedCol + 1).setValue(now);
      }
      var activeHistId = rIdCol !== -1 ? String(renterVals[r][rIdCol] || "").trim() : "";
      var activeUid = rUidCol !== -1 ? String(renterVals[r][rUidCol] || "").trim() : "";
      if (activeHistId) {
        syncRenterHistoryFamilyMembers_(activeHistId, activeUid, cleanMembers);
      }
    }
  }

  return {
    ok: true,
    flatId: flatId,
    familyMembers: cleanMembers,
    totalFamilyMembers: totalCount,
    savedToSheets: true,
  };
}

function normalizeFlatName_(name) {
  return String(name || "").trim().replace(/\s+/g, " ").toLowerCase();
}

function hasDuplicateFlatNameInProperty_(propertyId, flatName, excludeFlatId) {
  var normCandidate = normalizeFlatName_(flatName);
  var targetProp = String(propertyId || "").trim();
  if (!normCandidate || !targetProp) return false;
  var flats = readFlats_();
  for (var i = 0; i < flats.length; i++) {
    var f = flats[i];
    if (excludeFlatId && f.id === String(excludeFlatId)) continue;
    if (String(f.propertyId || "").trim() === targetProp && normalizeFlatName_(f.flatName) === normCandidate) {
      return true;
    }
  }
  return false;
}

function isBillIdAlreadySaved_(billId) {
  var cleanId = String(billId || "").trim();
  if (!cleanId) return false;
  var rows = readRawSheetMaps_(SHEET_NAMES.BILLS);
  for (var i = 0; i < rows.length; i++) {
    var existingId = asString_(pickVal_(rows[i].norm, ["ID"]));
    if (existingId && existingId === cleanId) {
      return true;
    }
  }
  return false;
}

function preserveFlatMeterReadingsOnSave_(flatObj) {
  if (!flatObj || !flatObj.id) return flatObj;
  var flats = readFlats_();
  for (var i = 0; i < flats.length; i++) {
    if (flats[i].id === flatObj.id) {
      var prev = flats[i];
      flatObj.lastElectricityReading = Math.max(
        Number(prev.lastElectricityReading || 0),
        Number(flatObj.lastElectricityReading || 0)
      );
      flatObj.lastPngReading = Math.max(
        Number(prev.lastPngReading || 0),
        Number(flatObj.lastPngReading || 0)
      );
      flatObj.lastWaterReading = Math.max(
        Number(prev.lastWaterReading || 0),
        Number(flatObj.lastWaterReading || 0)
      );
      if (!flatObj.lastReadingMonth && prev.lastReadingMonth) {
        flatObj.lastReadingMonth = String(prev.lastReadingMonth);
      }
      break;
    }
  }
  return flatObj;
}

function updateFlatLastReadings_(flatId, readings) {
  if (!flatId || !readings) return;
  var flats = readFlats_();
  for (var i = 0; i < flats.length; i++) {
    if (flats[i].id === flatId) {
      flats[i].lastElectricityReading = Math.max(
        Number(flats[i].lastElectricityReading || 0),
        Number(readings.elec || 0)
      );
      flats[i].lastPngReading = Math.max(
        Number(flats[i].lastPngReading || 0),
        Number(readings.png || 0)
      );
      flats[i].lastWaterReading = Math.max(
        Number(flats[i].lastWaterReading || 0),
        Number(readings.water || 0)
      );
      if (readings.month) {
        flats[i].lastReadingMonth = String(readings.month);
      }
      upsertRowDynamic_(SHEET_NAMES.FLAT, "ID", flatId, flatToFields_(flats[i]));
      return;
    }
  }
}

function roundShiftMoney_(val) {
  var n = Number(val);
  if (isNaN(n) || !isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

/**
 * Reads the Google Sheet Bills ledger for the old flat (without moving or altering any bill rows)
 * and computes the shifting tenant's exact Net Balance = Total Advance + Total Paid - Total Billed.
 *  - netBalance < 0  => Due exists (dueAmount = Math.abs(netBalance), advanceAmount = 0)
 *  - netBalance > 0  => Advance exists (advanceAmount = netBalance, dueAmount = 0)
 *  - netBalance === 0 => Settled (dueAmount = 0, advanceAmount = 0)
 */
function calculateOldFlatTenantNetBalanceFromSheet_(sourceFlat) {
  var zeroResult = {
    totalAdvance: 0,
    totalPaid: 0,
    totalBilled: 0,
    netBalance: 0,
    dueAmount: 0,
    advanceAmount: 0,
    carriedForwardAmount: 0,
    carriedForwardType: "",
    matchedBillCount: 0,
  };
  if (!sourceFlat || !sourceFlat.id) return zeroResult;

  var srcFlatId = String(sourceFlat.id || "").trim();
  var srcUid = String(sourceFlat.uniqueId || sourceFlat.renterId || "").trim().toLowerCase();
  var srcName = String(sourceFlat.renterName || "").trim().toLowerCase();
  var resetCutoff = Math.max(
    Number(sourceFlat.assignedAtMs || 0),
    Number(sourceFlat.balanceResetAtMs || 0)
  );

  var allBills = readBills_();
  var matchedBills = [];
  for (var i = 0; i < allBills.length; i++) {
    var b = allBills[i];
    if (!b || String(b.flatId || "").trim() !== srcFlatId) continue;
    var billCreatedMs = Number(b.createdAtMs || 0);
    if (resetCutoff > 0 && billCreatedMs > 0 && billCreatedMs <= resetCutoff) continue;

    var billUid = String(b.renterId || b.uniqueId || "").trim().toLowerCase();
    var billName = String(b.renterName || "").trim().toLowerCase();
    if (srcUid && billUid && billUid !== "vacant") {
      if (srcUid !== billUid) continue;
    } else if (srcName && billName) {
      if (srcName !== billName) continue;
    }
    matchedBills.push(b);
  }

  matchedBills.sort(function (a, b) {
    var ka = String(a.billingMonthKey || "");
    var kb = String(b.billingMonthKey || "");
    if (ka < kb) return -1;
    if (ka > kb) return 1;
    return Number(a.createdAtMs || 0) - Number(b.createdAtMs || 0);
  });

  var totalAdvance = 0;
  var totalPaid = 0;
  var totalBilled = 0;

  var existingAdv = Math.max(
    0,
    roundShiftMoney_(sourceFlat.openingAdvance !== undefined ? sourceFlat.openingAdvance : sourceFlat.carriedForwardAdvance || 0)
  );
  var existingDue = Math.max(
    0,
    roundShiftMoney_(sourceFlat.openingDue !== undefined ? sourceFlat.openingDue : sourceFlat.carriedForwardDue || 0)
  );
  if (existingAdv === 0 && existingDue === 0) {
    var fallbackCf = Math.abs(roundShiftMoney_(sourceFlat.carriedForwardAmount || 0));
    if (fallbackCf > 0) {
      if (String(sourceFlat.carriedForwardType || "").toLowerCase() === "advance") {
        existingAdv = fallbackCf;
      } else {
        existingDue = fallbackCf;
      }
    }
  }

  if (matchedBills.length > 0) {
    var firstBill = matchedBills[0];
    var firstCarryAmt = Math.abs(roundShiftMoney_(firstBill.carryForwardAmount || 0));
    if (firstCarryAmt > 0) {
      if (String(firstBill.carryForwardType || "").toLowerCase() === "advance") {
        totalAdvance = roundShiftMoney_(totalAdvance + firstCarryAmt);
      } else {
        totalBilled = roundShiftMoney_(totalBilled + firstCarryAmt);
      }
    } else if (existingAdv > 0 || existingDue > 0) {
      totalAdvance = roundShiftMoney_(totalAdvance + existingAdv);
      totalBilled = roundShiftMoney_(totalBilled + existingDue);
    }

    for (var j = 0; j < matchedBills.length; j++) {
      var bill = matchedBills[j];
      var paid = Math.max(0, roundShiftMoney_(bill.totalAmountPaid || 0));
      totalPaid = roundShiftMoney_(totalPaid + paid);

      var elecCharge = roundShiftMoney_((bill.electricity && bill.electricity.charge) || 0);
      var pngCharge = roundShiftMoney_((bill.pngGas && bill.pngGas.charge) || 0);
      var waterCharge = roundShiftMoney_((bill.water && bill.water.charge) || 0);
      var baseRent = Math.max(0, roundShiftMoney_(bill.baseRent || 0));
      var netAdd = roundShiftMoney_(bill.netAdditional || 0);
      var componentSum = roundShiftMoney_(baseRent + elecCharge + pngCharge + waterCharge + netAdd);

      var monthBilled = 0;
      if (componentSum > 0) {
        monthBilled = componentSum;
      } else {
        var bCarryAbs = Math.abs(roundShiftMoney_(bill.carryForwardAmount || 0));
        var signedCarry =
          String(bill.carryForwardType || "").toLowerCase() === "advance" ? -bCarryAbs : bCarryAbs;
        monthBilled = Math.max(0, roundShiftMoney_(Number(bill.grandTotalBilled || 0) - signedCarry));
      }
      totalBilled = roundShiftMoney_(totalBilled + monthBilled);
    }
  } else {
    totalAdvance = existingAdv;
    totalBilled = existingDue;
  }

  var netBalance = roundShiftMoney_(totalAdvance + totalPaid - totalBilled);
  var dueAmount = netBalance < 0 ? roundShiftMoney_(Math.abs(netBalance)) : 0;
  var advanceAmount = netBalance > 0 ? roundShiftMoney_(netBalance) : 0;
  var carriedForwardAmount = dueAmount > 0 ? dueAmount : advanceAmount;
  var carriedForwardType = dueAmount > 0 ? "pending_due" : advanceAmount > 0 ? "advance" : "";

  return {
    totalAdvance: totalAdvance,
    totalPaid: totalPaid,
    totalBilled: totalBilled,
    netBalance: netBalance,
    dueAmount: dueAmount,
    advanceAmount: advanceAmount,
    carriedForwardAmount: carriedForwardAmount,
    carriedForwardType: carriedForwardType,
    matchedBillCount: matchedBills.length,
  };
}

/**
 * Ensures transfer columns exist by header name on Flat sheet and updates
 * Shift_Text / Opening_Due / Opening_Advance / Carry-Forward / Shift metadata columns by header name.
 */
function applyShiftFlatBalanceColumns_(flatId, shiftColumnValues) {
  var cleanId = String(flatId || "").trim();
  if (!cleanId || !shiftColumnValues) return;

  var sheet = getOrCreateSheet_(SHEET_NAMES.FLAT);
  ensureSheetColumnsByHeader_(sheet, SHEET_HEADERS.Flat);
  var headers = getFixedWritableHeaders_(sheet, SHEET_NAMES.FLAT);
  var keyColIdx = findHeaderIndex_(headers, "ID");
  if (keyColIdx === -1 || headers.length === 0) return;

  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return;

  var allData = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  var rowIndex = -1;
  var existingRow = null;
  for (var r = 0; r < allData.length; r++) {
    if (isRowEmpty_(allData[r])) continue;
    if (String(allData[r][keyColIdx] || "").trim() === cleanId) {
      rowIndex = r + 2;
      existingRow = allData[r];
      break;
    }
  }
  if (rowIndex === -1) return;

  var aliasGroups = [
    {
      aliases: ["Shift_Text", "shiftText"],
      value: shiftColumnValues.shiftText,
    },
    {
      aliases: ["Opening_Due", "openingDue"],
      value: shiftColumnValues.openingDue !== undefined ? shiftColumnValues.openingDue : shiftColumnValues.dueAmount,
    },
    {
      aliases: ["Opening_Advance", "openingAdvance"],
      value:
        shiftColumnValues.openingAdvance !== undefined
          ? shiftColumnValues.openingAdvance
          : shiftColumnValues.advanceAmount,
    },
    {
      aliases: ["Carried_Forward_Due", "Rent_in_Arrears", "Pending_Due", "Due_Amount", "Due", "Arrears", "carriedForwardDue"],
      value: shiftColumnValues.dueAmount,
    },
    {
      aliases: ["Carried_Forward_Advance", "Advance_Amount", "Advance_Balance", "Advance", "carriedForwardAdvance"],
      value: shiftColumnValues.advanceAmount,
    },
    {
      aliases: ["Carried_Forward_Amount", "carriedForwardAmount"],
      value: shiftColumnValues.carriedForwardAmount,
    },
    {
      aliases: ["Carried_Forward_Type", "carriedForwardType"],
      value: shiftColumnValues.carriedForwardType,
    },
    {
      aliases: ["Remaining_Balance", "Active_Balance", "Net_Balance", "Balance"],
      value: shiftColumnValues.remainingBalance,
    },
    {
      aliases: ["Shifted_From_Flat_ID", "shiftedFromFlatId"],
      value: shiftColumnValues.shiftedFromFlatId,
    },
    {
      aliases: ["Shifted_From_Flat_Name", "shiftedFromFlatName"],
      value: shiftColumnValues.shiftedFromFlatName,
    },
    {
      aliases: ["Shifted_From_Property_Name", "shiftedFromPropertyName"],
      value: shiftColumnValues.shiftedFromPropertyName,
    },
    {
      aliases: ["Shifted_Date", "shiftedDate", "Shifted_From_Date", "shiftedFromDate"],
      value: shiftColumnValues.shiftedDate,
    },
    {
      aliases: ["Shifted_To_Flat_ID", "shiftedToFlatId"],
      value: shiftColumnValues.shiftedToFlatId,
    },
    {
      aliases: ["Shifted_To_Flat_Name", "shiftedToFlatName"],
      value: shiftColumnValues.shiftedToFlatName,
    },
    {
      aliases: ["Shifted_To_Property_Name", "shiftedToPropertyName"],
      value: shiftColumnValues.shiftedToPropertyName,
    },
  ];

  for (var g = 0; g < aliasGroups.length; g++) {
    var group = aliasGroups[g];
    if (group.value === undefined) continue;
    var nextVal = sanitizeCellValue_(group.value);
    for (var a = 0; a < group.aliases.length; a++) {
      var colIdx = findHeaderIndex_(headers, group.aliases[a]);
      if (colIdx === -1 || colIdx >= headers.length || isForbiddenColumnName_(headers[colIdx])) continue;
      if (!areSheetCellValuesEqual_(existingRow[colIdx], nextVal)) {
        sheet.getRange(rowIndex, colIdx + 1).setValue(nextVal);
        existingRow[colIdx] = nextVal;
      }
    }
  }
}

function shiftFlatTenantById_(sourceFlatId, targetFlatId, payload) {
  var flats = readFlats_();
  var source = null;
  var target = null;
  for (var i = 0; i < flats.length; i++) {
    if (flats[i].id === sourceFlatId) source = flats[i];
    if (flats[i].id === targetFlatId) target = flats[i];
  }
  if (!source || !target) {
    return { ok: false, error: "Source or target flat not found in Google Sheets." };
  }

  // 1. Read & compute exact Net Balance = Total Advance + Total Paid - Total Billed
  //    (including openingDue / openingAdvance if no bills exist or first bill had 0 carry-forward).
  var balance = calculateOldFlatTenantNetBalanceFromSheet_(source);
  var oldDue = Math.max(0, roundShiftMoney_(balance.dueAmount || 0));
  var oldAdvance = Math.max(0, roundShiftMoney_(balance.advanceAmount || 0));
  var nowShiftMs = Date.now();
  var shiftDate = istDateString_(nowShiftMs);
  var incomingTarget = payload && payload.targetFlat && typeof payload.targetFlat === "object" ? payload.targetFlat : null;
  var props = readProperties_();
  var srcPropName = "";
  var dstPropName = "";
  for (var p = 0; p < props.length; p++) {
    if (props[p].id === source.propertyId) srcPropName = String(props[p].name || "");
    if (props[p].id === target.propertyId) dstPropName = String(props[p].name || "");
  }
  var sourceDisplayName = srcPropName ? srcPropName + " - " + source.flatName : String(source.flatName || "");
  var targetDisplayName = dstPropName ? dstPropName + " - " + target.flatName : String(target.flatName || "");
  var oldShiftText = "Shifted to " + targetDisplayName;
  var newShiftText = "Shifted from " + sourceDisplayName + " -> Present: " + targetDisplayName;

  var origSourceName = String(source.renterName || (incomingTarget && incomingTarget.renterName) || "").trim();
  var origSourceUid = String(source.uniqueId || source.renterId || (incomingTarget && (incomingTarget.uniqueId || incomingTarget.renterId)) || "").trim();

  // 2. FIRST copy old due & advance into openingDue & openingAdvance on the NEW record (target flat + new active Renter row)
  target.renterName = origSourceName;
  target.renterId = origSourceUid;
  target.uniqueId = origSourceUid;
  target.aadhaarNumber = incomingTarget && incomingTarget.aadhaarNumber !== undefined ? String(incomingTarget.aadhaarNumber || "") : source.aadhaarNumber;
  target.mobileNumber = incomingTarget && incomingTarget.mobileNumber !== undefined ? String(incomingTarget.mobileNumber || "") : source.mobileNumber;
  target.altMobileNumber = incomingTarget && incomingTarget.altMobileNumber !== undefined ? String(incomingTarget.altMobileNumber || "") : source.altMobileNumber;
  target.address = incomingTarget && incomingTarget.address !== undefined ? String(incomingTarget.address || "") : source.address;
  target.rentPaymentMode = normalizeRentPaymentMode_(incomingTarget && incomingTarget.rentPaymentMode ? incomingTarget.rentPaymentMode : source.rentPaymentMode);
  var incomingFamily =
    incomingTarget && Array.isArray(incomingTarget.familyMembers)
      ? incomingTarget.familyMembers
      : [];
  var sourceFamily = Array.isArray(source.familyMembers) ? source.familyMembers : [];
  target.familyMembers = incomingFamily.length > 0 ? incomingFamily : sourceFamily;
  target.totalFamilyMembers = Math.max(
    target.familyMembers.length > 0 ? target.familyMembers.length + 1 : 1,
    Number(
      (incomingTarget && incomingTarget.totalFamilyMembers !== undefined
        ? incomingTarget.totalFamilyMembers
        : source.totalFamilyMembers) || 0
    )
  );
  target.renterPhotoUrl = incomingTarget && incomingTarget.renterPhotoUrl !== undefined ? String(incomingTarget.renterPhotoUrl || "") : source.renterPhotoUrl;
  target.aadhaarFrontUrl = incomingTarget && incomingTarget.aadhaarFrontUrl !== undefined ? String(incomingTarget.aadhaarFrontUrl || "") : source.aadhaarFrontUrl;
  target.aadhaarBackUrl = incomingTarget && incomingTarget.aadhaarBackUrl !== undefined ? String(incomingTarget.aadhaarBackUrl || "") : source.aadhaarBackUrl;
  target.rentAmount = incomingTarget && incomingTarget.rentAmount !== undefined ? Number(incomingTarget.rentAmount || 0) : Number(source.rentAmount || 0);
  target.electricityFixedRate = incomingTarget && incomingTarget.electricityFixedRate !== undefined ? Number(incomingTarget.electricityFixedRate || 0) : Number(source.electricityFixedRate || 0);
  target.pngFixedRate = incomingTarget && incomingTarget.pngFixedRate !== undefined ? Number(incomingTarget.pngFixedRate || 0) : Number(source.pngFixedRate || 0);
  target.waterFixedRate = incomingTarget && incomingTarget.waterFixedRate !== undefined ? Number(incomingTarget.waterFixedRate || 0) : Number(source.waterFixedRate || 0);
  if (incomingTarget && incomingTarget.checklist && typeof incomingTarget.checklist === "object") {
    target.checklist = incomingTarget.checklist;
  } else if (source.checklist) {
    target.checklist = source.checklist;
  }

  target.renterStatus = "Active";
  target.status = "Active";
  target.shiftText = newShiftText;
  target.joinDate = String((incomingTarget && incomingTarget.joinDate) || source.joinDate || shiftDate);
  target.endDate = "";
  target.assignedAtMs = nowShiftMs;
  target.balanceResetAtMs = nowShiftMs;
  target.openingDue = oldDue;
  target.openingAdvance = oldAdvance;
  target.due = oldDue;
  target.advance = oldAdvance;
  target.carriedForwardDue = oldDue;
  target.carriedForwardAdvance = oldAdvance;
  target.carriedForwardAmount = balance.carriedForwardAmount;
  target.carriedForwardType = balance.carriedForwardType;
  target.shiftedFromFlatId = source.id;
  target.shiftedFromFlatName = sourceDisplayName;
  target.shiftedFromPropertyName = srcPropName;
  target.shiftedDate = shiftDate;
  target.shiftedToFlatId = "";
  target.shiftedToFlatName = "";
  target.shiftedToPropertyName = "";
  var targetRemainingBalance = oldDue > 0 ? oldDue : oldAdvance > 0 ? -oldAdvance : 0;

  var safeTarget = preserveFlatMeterReadingsOnSave_(prepareFlatObject_(target));
  safeTarget.status = "Active";
  safeTarget.renterStatus = "Active";
  safeTarget.shiftText = newShiftText;
  safeTarget.openingDue = oldDue;
  safeTarget.openingAdvance = oldAdvance;
  safeTarget.due = oldDue;
  safeTarget.advance = oldAdvance;
  safeTarget.carriedForwardDue = oldDue;
  safeTarget.carriedForwardAdvance = oldAdvance;
  safeTarget.carriedForwardAmount = balance.carriedForwardAmount;
  safeTarget.carriedForwardType = balance.carriedForwardType;
  safeTarget.shiftedFromFlatId = source.id;
  safeTarget.shiftedFromFlatName = sourceDisplayName;
  safeTarget.shiftedFromPropertyName = srcPropName;
  safeTarget.shiftedDate = shiftDate;
  safeTarget.shiftedToFlatId = "";
  safeTarget.shiftedToFlatName = "";
  safeTarget.shiftedToPropertyName = "";

  // Clear old flat's family rows first so member IDs transfer cleanly without ID collision
  syncFamilyMembers_(source.id, []);
  // Persist NEW flat and NEW active Renter record first
  upsertRowFixed_(SHEET_NAMES.FLAT, "ID", safeTarget.id, flatToFields_(safeTarget));
  if (Array.isArray(safeTarget.familyMembers)) {
    syncFamilyMembers_(safeTarget.id, safeTarget.familyMembers);
  }

  var activeRec = payload && payload.activeTargetHistoryRecord && typeof payload.activeTargetHistoryRecord === "object" ? payload.activeTargetHistoryRecord : null;
  var newHistId = String((activeRec && activeRec.id) || ("hist_" + safeTarget.id + "_" + (origSourceUid || nowShiftMs)));
  var newActiveRecord = {
    id: newHistId,
    uniqueId: origSourceUid,
    renterId: origSourceUid,
    propertyId: safeTarget.propertyId || "",
    propertyName: dstPropName,
    flatId: safeTarget.id,
    flatName: safeTarget.flatName || "",
    renterName: origSourceName,
    status: "Active",
    shiftText: newShiftText,
    openingDue: oldDue,
    openingAdvance: oldAdvance,
    due: oldDue,
    advance: oldAdvance,
    remainingBalance: targetRemainingBalance,
    carriedForwardDue: oldDue,
    carriedForwardAdvance: oldAdvance,
    carriedForwardAmount: balance.carriedForwardAmount,
    carriedForwardType: balance.carriedForwardType,
    shiftedFromFlatId: source.id,
    shiftedFromFlatName: sourceDisplayName,
    shiftedFromPropertyName: srcPropName,
    shiftedDate: shiftDate,
    shiftedToFlatId: "",
    shiftedToFlatName: "",
    shiftedToPropertyName: "",
    mobileNumber: safeTarget.mobileNumber || "",
    altMobileNumber: safeTarget.altMobileNumber || "",
    aadhaarNumber: safeTarget.aadhaarNumber || "",
    address: safeTarget.address || "",
    joinDate: safeTarget.joinDate || shiftDate,
    endDate: "",
    rentPaymentMode: safeTarget.rentPaymentMode || "Advance",
    totalFamilyMembers: Number(safeTarget.totalFamilyMembers || 1),
    rentAmount: Number(safeTarget.rentAmount || 0),
    electricityFixedRate: Number(safeTarget.electricityFixedRate || 0),
    pngFixedRate: Number(safeTarget.pngFixedRate || 0),
    waterFixedRate: Number(safeTarget.waterFixedRate || 0),
    electricityMeterNumber: safeTarget.electricityMeterNumber || "",
    pngMeterNumber: safeTarget.pngMeterNumber || "",
    waterMeterNumber: safeTarget.waterMeterNumber || "",
    renterPhotoUrl: safeTarget.renterPhotoUrl || "",
    aadhaarFrontUrl: safeTarget.aadhaarFrontUrl || "",
    aadhaarBackUrl: safeTarget.aadhaarBackUrl || "",
    familyMembers: Array.isArray(safeTarget.familyMembers) ? safeTarget.familyMembers : [],
  };
  if (origSourceName || origSourceUid) {
    upsertRowFixed_(SHEET_NAMES.RENTER, "ID", newHistId, renterHistoryToFields_(newActiveRecord));
    if (Array.isArray(safeTarget.familyMembers) && safeTarget.familyMembers.length > 0) {
      syncRenterHistoryFamilyMembers_(newHistId, origSourceUid, safeTarget.familyMembers);
    }
  }

  applyShiftFlatBalanceColumns_(safeTarget.id, {
    shiftText: newShiftText,
    openingDue: oldDue,
    openingAdvance: oldAdvance,
    dueAmount: oldDue,
    advanceAmount: oldAdvance,
    carriedForwardAmount: balance.carriedForwardAmount,
    carriedForwardType: balance.carriedForwardType,
    remainingBalance: targetRemainingBalance,
    shiftedFromFlatId: source.id,
    shiftedFromFlatName: sourceDisplayName,
    shiftedFromPropertyName: srcPropName,
    shiftedDate: shiftDate,
    shiftedToFlatId: "",
    shiftedToFlatName: "",
    shiftedToPropertyName: "",
  });

  // 3. THEN set old Renter history record to status = "Shifted", shiftText = "Shifted to <New Property> - <New Flat>",
  //    and due = 0, advance = 0, openingDue = 0, openingAdvance = 0.
  var archivedRec = payload && payload.archivedRecord && typeof payload.archivedRecord === "object" ? payload.archivedRecord : null;
  var existingHistory = readRenterHistory_();
  var existingOldActiveId = "";
  for (var eh = existingHistory.length - 1; eh >= 0; eh--) {
    var hr = existingHistory[eh];
    if (
      String(hr.flatId || "") === String(source.id) &&
      String(hr.status || "") === "Active" &&
      ((origSourceUid && String(hr.uniqueId || hr.renterId || "") === origSourceUid) ||
        (origSourceName && String(hr.renterName || "").trim().toLowerCase() === origSourceName.toLowerCase()))
    ) {
      existingOldActiveId = String(hr.id || "");
      break;
    }
  }
  var oldHistId =
    existingOldActiveId ||
    String((archivedRec && archivedRec.id) || ("hist_" + source.id + "_" + (origSourceUid || nowShiftMs)));

  var oldArchivedRecord = {
    id: oldHistId,
    uniqueId: origSourceUid,
    renterId: origSourceUid,
    propertyId: source.propertyId || "",
    propertyName: srcPropName,
    flatId: source.id,
    flatName: source.flatName || "",
    renterName: origSourceName,
    status: "Shifted",
    shiftText: oldShiftText,
    openingDue: 0,
    openingAdvance: 0,
    due: 0,
    advance: 0,
    remainingBalance: 0,
    carriedForwardDue: 0,
    carriedForwardAdvance: 0,
    carriedForwardAmount: 0,
    carriedForwardType: "",
    shiftedToFlatId: safeTarget.id,
    shiftedToFlatName: targetDisplayName,
    shiftedToPropertyName: dstPropName,
    shiftedDate: shiftDate,
    mobileNumber: source.mobileNumber || "",
    altMobileNumber: source.altMobileNumber || "",
    aadhaarNumber: source.aadhaarNumber || "",
    address: source.address || "",
    joinDate: source.joinDate || "",
    endDate: shiftDate,
    rentPaymentMode: source.rentPaymentMode || "Advance",
    totalFamilyMembers: Number(source.totalFamilyMembers || 1),
    rentAmount: Number(source.rentAmount || 0),
    electricityFixedRate: Number(source.electricityFixedRate || 0),
    pngFixedRate: Number(source.pngFixedRate || 0),
    waterFixedRate: Number(source.waterFixedRate || 0),
    electricityMeterNumber: source.electricityMeterNumber || "",
    pngMeterNumber: source.pngMeterNumber || "",
    waterMeterNumber: source.waterMeterNumber || "",
    renterPhotoUrl: source.renterPhotoUrl || "",
    aadhaarFrontUrl: source.aadhaarFrontUrl || "",
    aadhaarBackUrl: source.aadhaarBackUrl || "",
    familyMembers: Array.isArray(sourceFamily) ? sourceFamily : [],
  };
  if (origSourceName || origSourceUid) {
    upsertRowFixed_(SHEET_NAMES.RENTER, "ID", oldHistId, renterHistoryToFields_(oldArchivedRecord));
    if (Array.isArray(sourceFamily) && sourceFamily.length > 0) {
      syncRenterHistoryFamilyMembers_(oldHistId, origSourceUid, sourceFamily);
    }
  }

  // 4. Mark old flat as Vacant and set due = 0, advance = 0, openingDue = 0, openingAdvance = 0, shiftText = ""
  source.renterName = "";
  source.renterId = "";
  source.uniqueId = "";
  source.aadhaarNumber = "";
  source.mobileNumber = "";
  source.altMobileNumber = "";
  source.address = "";
  source.rentPaymentMode = "Advance";
  source.totalFamilyMembers = 0;
  source.familyMembers = [];
  source.renterPhotoUrl = "";
  source.aadhaarFrontUrl = "";
  source.aadhaarBackUrl = "";
  source.renterStatus = "Vacant";
  source.status = "Vacant";
  source.shiftText = "";
  source.joinDate = "";
  source.endDate = "";
  source.rentAmount = 0;
  source.electricityFixedRate = 0;
  source.pngFixedRate = 0;
  source.waterFixedRate = 0;
  source.balanceResetAtMs = nowShiftMs;
  source.openingDue = 0;
  source.openingAdvance = 0;
  source.due = 0;
  source.advance = 0;
  source.shiftedFromFlatId = "";
  source.shiftedFromFlatName = "";
  source.shiftedFromPropertyName = "";
  source.shiftedDate = "";
  source.shiftedToFlatId = "";
  source.shiftedToFlatName = "";
  source.shiftedToPropertyName = "";
  source.carriedForwardDue = 0;
  source.carriedForwardAdvance = 0;
  source.carriedForwardAmount = 0;
  source.carriedForwardType = "";

  var safeSource = preserveFlatMeterReadingsOnSave_(prepareFlatObject_(source));
  safeSource.status = "Vacant";
  safeSource.renterStatus = "Vacant";
  safeSource.shiftText = "";
  safeSource.openingDue = 0;
  safeSource.openingAdvance = 0;
  safeSource.due = 0;
  safeSource.advance = 0;
  safeSource.carriedForwardDue = 0;
  safeSource.carriedForwardAdvance = 0;
  safeSource.carriedForwardAmount = 0;
  safeSource.carriedForwardType = "";
  upsertRowFixed_(SHEET_NAMES.FLAT, "ID", safeSource.id, flatToFields_(safeSource));
  syncFamilyMembers_(safeSource.id, []);

  applyShiftFlatBalanceColumns_(safeSource.id, {
    shiftText: "",
    openingDue: 0,
    openingAdvance: 0,
    dueAmount: 0,
    advanceAmount: 0,
    carriedForwardAmount: 0,
    carriedForwardType: "",
    remainingBalance: 0,
    shiftedFromFlatId: "",
    shiftedFromFlatName: "",
    shiftedFromPropertyName: "",
    shiftedDate: "",
    shiftedToFlatId: "",
    shiftedToFlatName: "",
    shiftedToPropertyName: "",
  });

  return {
    ok: true,
    sourceFlatId: safeSource.id,
    targetFlatId: safeTarget.id,
    status: "Active",
    oldStatus: "Shifted",
    shiftText: newShiftText,
    oldShiftText: oldShiftText,
    openingDue: oldDue,
    openingAdvance: oldAdvance,
    due: oldDue,
    advance: oldAdvance,
    totalAdvance: balance.totalAdvance,
    totalPaid: balance.totalPaid,
    totalBilled: balance.totalBilled,
    netBalance: balance.netBalance,
    dueAmount: oldDue,
    advanceAmount: oldAdvance,
    carriedForwardDue: oldDue,
    carriedForwardAdvance: oldAdvance,
    carriedForwardAmount: balance.carriedForwardAmount,
    carriedForwardType: balance.carriedForwardType,
    matchedBillCount: balance.matchedBillCount,
    sourceFlat: safeSource,
    targetFlat: safeTarget,
    archivedRecord: oldArchivedRecord,
    activeTargetHistoryRecord: newActiveRecord,
  };
}

function collectDriveFileIdsFromObject_(obj, targetMap) {
  if (!obj || typeof obj !== "object") return;
  var keys = Object.keys(obj);
  for (var i = 0; i < keys.length; i++) {
    var val = obj[keys[i]];
    if (val && typeof val === "object") {
      collectDriveFileIdsFromObject_(val, targetMap);
    } else if (typeof val === "string") {
      var trimmed = val.trim();
      if (
        trimmed.indexOf("drive.google.com") !== -1 ||
        trimmed.indexOf("googleusercontent.com") !== -1 ||
        /fileid|drivefileid/i.test(keys[i])
      ) {
        var fid = extractDriveFileIdFromInput_(trimmed);
        if (fid) targetMap[fid] = true;
      }
    }
  }
}

function deleteDriveFileByIdSilent_(rawFileId) {
  var fileId = extractDriveFileIdFromInput_(rawFileId);
  if (!fileId) return false;
  var deleted = false;
  try {
    if (typeof Drive !== "undefined" && Drive && Drive.Files) {
      if (typeof Drive.Files.remove === "function") {
        Drive.Files.remove(fileId);
        deleted = true;
      } else if (typeof Drive.Files.delete === "function") {
        Drive.Files.delete(fileId);
        deleted = true;
      }
    }
  } catch (e) {}
  if (!deleted) {
    try {
      DriveApp.getFileById(fileId).setTrashed(true);
      deleted = true;
    } catch (e2) {}
  }
  try {
    deleteRowsByColumnValue_(SHEET_NAMES.UPLOADS, "DriveFileId", fileId);
  } catch (e3) {}
  return deleted;
}

function cascadeDeleteProperty_(propertyId, extraBody) {
  var targetPropId = String(propertyId || "").trim();
  if (!targetPropId) return { deletedFlats: 0, deletedRenters: 0, deletedBills: 0, deletedUniqueIds: 0, deletedDriveFiles: 0 };

  var propName = "";
  var props = readProperties_();
  for (var p = 0; p < props.length; p++) {
    if (props[p].id === targetPropId) {
      propName = String(props[p].name || "").trim();
      break;
    }
  }

  var flatIdMap = {};
  var flatNameMap = {};
  var uniqueIdMap = {};
  var driveFileIdMap = {};

  if (extraBody && Array.isArray(extraBody.uniqueIds)) {
    for (var eu = 0; eu < extraBody.uniqueIds.length; eu++) {
      var cuid = normalizeUniqueId_(extraBody.uniqueIds[eu]);
      if (cuid) uniqueIdMap[cuid] = true;
    }
  }
  if (extraBody && Array.isArray(extraBody.driveFileIds)) {
    for (var ef = 0; ef < extraBody.driveFileIds.length; ef++) {
      var cfid = extractDriveFileIdFromInput_(extraBody.driveFileIds[ef]);
      if (cfid) driveFileIdMap[cfid] = true;
    }
  }

  // 1. Collect all Flats in this Property + their active renter Unique IDs & Drive files
  var flats = readFlats_();
  var deletedFlatsCount = 0;
  for (var i = 0; i < flats.length; i++) {
    if (flats[i].propertyId === targetPropId) {
      flatIdMap[flats[i].id] = true;
      if (flats[i].flatName) flatNameMap[String(flats[i].flatName).trim().toLowerCase()] = true;
      var fUid = normalizeUniqueId_(flats[i].uniqueId || flats[i].renterId);
      if (fUid) uniqueIdMap[fUid] = true;
      collectDriveFileIdsFromObject_(flats[i], driveFileIdMap);
      deleteRowsByColumnValue_(SHEET_NAMES.FAMILY_MEMBERS, "Flat_ID", flats[i].id);
      deletedFlatsCount++;
    }
  }

  // 2. Collect all Renters (active + past/historical) in this Property or its Flats
  var renters = readRenterHistory_();
  var deletedRentersCount = 0;
  for (var r = 0; r < renters.length; r++) {
    var rec = renters[r];
    var recUid = normalizeUniqueId_(rec.uniqueId || rec.renterId);
    var belongsToProp =
      rec.propertyId === targetPropId ||
      (rec.flatId && flatIdMap[rec.flatId]) ||
      (propName && String(rec.propertyName || "").trim().toLowerCase() === propName.toLowerCase()) ||
      (recUid && uniqueIdMap[recUid]);
    if (belongsToProp) {
      if (recUid) uniqueIdMap[recUid] = true;
      collectDriveFileIdsFromObject_(rec, driveFileIdMap);
      deleteRowsByColumnValue_(SHEET_NAMES.RENTER, "ID", rec.id);
      deletedRentersCount++;
    }
  }
  deleteRowsByColumnValue_(SHEET_NAMES.RENTER, "Property_ID", targetPropId);
  var flatIdsList = Object.keys(flatIdMap);
  for (var fi = 0; fi < flatIdsList.length; fi++) {
    deleteRowsByColumnValue_(SHEET_NAMES.RENTER, "Flat_ID", flatIdsList[fi]);
    deleteRowsByColumnValue_(SHEET_NAMES.BILLS, "Flat_ID", flatIdsList[fi]);
    deleteRowsByColumnValue_(SHEET_NAMES.MESSAGES, "Flat_ID", flatIdsList[fi]);
  }

  // 3. Collect all Bills & Transactions in this Property or its Flats + Drive meter/payment photos
  var bills = readBills_();
  var deletedBillsCount = 0;
  for (var j = 0; j < bills.length; j++) {
    var b = bills[j];
    if (b.propertyId === targetPropId || (b.flatId && flatIdMap[b.flatId])) {
      var bUid = normalizeUniqueId_(b.renterId || b.uniqueId);
      if (bUid) uniqueIdMap[bUid] = true;
      collectDriveFileIdsFromObject_(b, driveFileIdMap);
      deleteRowsByColumnValue_(SHEET_NAMES.BILL_INSTALLMENTS, "Bill_ID", b.id);
      deleteRowsByColumnValue_(SHEET_NAMES.BILLS, "ID", b.id);
      deletedBillsCount++;
    }
  }
  deleteRowsByColumnValue_(SHEET_NAMES.BILLS, "Property_ID", targetPropId);
  deleteRowsByColumnValue_(SHEET_NAMES.EXPENSES, "Property_ID", targetPropId);
  deleteRowsByColumnValue_(SHEET_NAMES.MESSAGES, "Property_ID", targetPropId);

  // 4. Delete all Unique IDs associated with this Property & its Renters from UsedUniqueIDs
  var uniqueIdKeys = Object.keys(uniqueIdMap);
  for (var u = 0; u < uniqueIdKeys.length; u++) {
    deleteRowsByColumnValue_(SHEET_NAMES.USED_UNIQUE_IDS, "Unique ID", uniqueIdKeys[u]);
    deleteRowsByColumnValue_(SHEET_NAMES.RENTER, "Unique ID", uniqueIdKeys[u]);
  }
  if (propName) {
    deleteRowsByColumnValue_(SHEET_NAMES.USED_UNIQUE_IDS, "Property_Name", propName);
  }

  // 5. Also scan DriveUploadsLog for any uploaded files matching flatIds / uniqueIds
  var uploadRows = readRawSheetMaps_(SHEET_NAMES.UPLOADS);
  for (var upIdx = 0; upIdx < uploadRows.length; upIdx++) {
    var un = uploadRows[upIdx].norm;
    var uLabel = asString_(pickVal_(un, ["Label", "FileName"])).toLowerCase();
    var uFileId = asString_(pickVal_(un, ["DriveFileId"]));
    if (!uFileId) continue;
    var labelMatches = false;
    for (var fk = 0; fk < flatIdsList.length; fk++) {
      if (uLabel.indexOf(flatIdsList[fk].toLowerCase()) !== -1) { labelMatches = true; break; }
    }
    if (!labelMatches) {
      for (var uk = 0; uk < uniqueIdKeys.length; uk++) {
        if (uniqueIdKeys[uk] && uLabel.indexOf(uniqueIdKeys[uk].toLowerCase()) !== -1) { labelMatches = true; break; }
      }
    }
    if (labelMatches) {
      driveFileIdMap[uFileId] = true;
    }
  }

  // 6. Delete Property & Flats rows
  deleteRowsByColumnValue_(SHEET_NAMES.FLAT, "Property_ID", targetPropId);
  deleteRowsByColumnValue_(SHEET_NAMES.PROPERTY, "ID", targetPropId);

  // 7. Permanently delete/trash all collected Google Drive files
  var driveIds = Object.keys(driveFileIdMap);
  var deletedDriveCount = 0;
  for (var d = 0; d < driveIds.length; d++) {
    if (deleteDriveFileByIdSilent_(driveIds[d])) {
      deletedDriveCount++;
    }
  }

  return {
    deletedFlats: deletedFlatsCount,
    deletedRenters: deletedRentersCount,
    deletedBills: deletedBillsCount,
    deletedUniqueIds: uniqueIdKeys.length,
    deletedDriveFiles: deletedDriveCount,
  };
}

function cascadeDeleteFlat_(flatId, extraBody) {
  var targetFlatId = String(flatId || "").trim();
  if (!targetFlatId) return { deletedRenters: 0, deletedBills: 0, deletedUniqueIds: 0, deletedDriveFiles: 0 };

  var uniqueIdMap = {};
  var driveFileIdMap = {};
  var targetFlatName = "";

  if (extraBody && Array.isArray(extraBody.uniqueIds)) {
    for (var eu = 0; eu < extraBody.uniqueIds.length; eu++) {
      var cuid = normalizeUniqueId_(extraBody.uniqueIds[eu]);
      if (cuid) uniqueIdMap[cuid] = true;
    }
  }
  if (extraBody && Array.isArray(extraBody.driveFileIds)) {
    for (var ef = 0; ef < extraBody.driveFileIds.length; ef++) {
      var cfid = extractDriveFileIdFromInput_(extraBody.driveFileIds[ef]);
      if (cfid) driveFileIdMap[cfid] = true;
    }
  }

  // 1. Inspect the Flat record before deleting it
  var flats = readFlats_();
  for (var f = 0; f < flats.length; f++) {
    if (flats[f].id === targetFlatId) {
      targetFlatName = String(flats[f].flatName || "").trim();
      var fUid = normalizeUniqueId_(flats[f].uniqueId || flats[f].renterId);
      if (fUid) uniqueIdMap[fUid] = true;
      collectDriveFileIdsFromObject_(flats[f], driveFileIdMap);
      break;
    }
  }

  // 2. Collect & delete all active and historical Renters associated with this Flat
  var renters = readRenterHistory_();
  var deletedRentersCount = 0;
  for (var r = 0; r < renters.length; r++) {
    var rec = renters[r];
    var recUid = normalizeUniqueId_(rec.uniqueId || rec.renterId);
    if (rec.flatId === targetFlatId || (recUid && uniqueIdMap[recUid])) {
      if (recUid) uniqueIdMap[recUid] = true;
      collectDriveFileIdsFromObject_(rec, driveFileIdMap);
      deleteRowsByColumnValue_(SHEET_NAMES.RENTER, "ID", rec.id);
      deletedRentersCount++;
    }
  }
  deleteRowsByColumnValue_(SHEET_NAMES.RENTER, "Flat_ID", targetFlatId);

  // 3. Collect & delete all Bills and Installments for this Flat + Drive meter/payment photos
  var bills = readBills_();
  var deletedBillsCount = 0;
  for (var j = 0; j < bills.length; j++) {
    if (bills[j].flatId === targetFlatId) {
      var bUid = normalizeUniqueId_(bills[j].renterId || bills[j].uniqueId);
      if (bUid) uniqueIdMap[bUid] = true;
      collectDriveFileIdsFromObject_(bills[j], driveFileIdMap);
      deleteRowsByColumnValue_(SHEET_NAMES.BILL_INSTALLMENTS, "Bill_ID", bills[j].id);
      deleteRowsByColumnValue_(SHEET_NAMES.BILLS, "ID", bills[j].id);
      deletedBillsCount++;
    }
  }
  deleteRowsByColumnValue_(SHEET_NAMES.BILLS, "Flat_ID", targetFlatId);
  deleteRowsByColumnValue_(SHEET_NAMES.BILL_INSTALLMENTS, "Flat_ID", targetFlatId);
  deleteRowsByColumnValue_(SHEET_NAMES.FAMILY_MEMBERS, "Flat_ID", targetFlatId);
  deleteRowsByColumnValue_(SHEET_NAMES.MESSAGES, "Flat_ID", targetFlatId);

  // 4. Delete all Unique IDs associated with this Flat's active & historical renters
  var uniqueIdKeys = Object.keys(uniqueIdMap);
  for (var u = 0; u < uniqueIdKeys.length; u++) {
    deleteRowsByColumnValue_(SHEET_NAMES.USED_UNIQUE_IDS, "Unique ID", uniqueIdKeys[u]);
    deleteRowsByColumnValue_(SHEET_NAMES.RENTER, "Unique ID", uniqueIdKeys[u]);
  }

  // 5. Scan DriveUploadsLog for any uploaded files matching this Flat or its Renters' Unique IDs
  var uploadRows = readRawSheetMaps_(SHEET_NAMES.UPLOADS);
  for (var upIdx = 0; upIdx < uploadRows.length; upIdx++) {
    var un = uploadRows[upIdx].norm;
    var uLabel = asString_(pickVal_(un, ["Label", "FileName"])).toLowerCase();
    var uFileId = asString_(pickVal_(un, ["DriveFileId"]));
    if (!uFileId) continue;
    var matches = uLabel.indexOf(targetFlatId.toLowerCase()) !== -1;
    if (!matches && targetFlatName) {
      matches = uLabel.indexOf(targetFlatName.replace(/[^\w.-]+/g, "_").toLowerCase()) !== -1;
    }
    if (!matches) {
      for (var uk = 0; uk < uniqueIdKeys.length; uk++) {
        if (uniqueIdKeys[uk] && uLabel.indexOf(uniqueIdKeys[uk].toLowerCase()) !== -1) {
          matches = true;
          break;
        }
      }
    }
    if (matches) {
      driveFileIdMap[uFileId] = true;
    }
  }

  // 6. Delete the Flat record itself
  deleteRowsByColumnValue_(SHEET_NAMES.FLAT, "ID", targetFlatId);

  // 7. Permanently delete/trash all collected Google Drive files
  var driveIds = Object.keys(driveFileIdMap);
  var deletedDriveCount = 0;
  for (var d = 0; d < driveIds.length; d++) {
    if (deleteDriveFileByIdSilent_(driveIds[d])) {
      deletedDriveCount++;
    }
  }

  return {
    deletedRenters: deletedRentersCount,
    deletedBills: deletedBillsCount,
    deletedUniqueIds: uniqueIdKeys.length,
    deletedDriveFiles: deletedDriveCount,
  };
}

/* ============================================================================
 * GOOGLE DRIVE FOLDER & SCANNER (Drive Folder ID Preserved)
 * ========================================================================== */

function handleDriveUpload_(body) {
  var base64 = String(body.fileBase64 || "");
  if (!base64) {
    return { ok: false, error: "Missing file payload." };
  }
  if (base64.indexOf(",") !== -1) {
    base64 = base64.split(",")[1];
  }
  var mimeType = String(body.mimeType || "image/jpeg");
  var originalName = String(body.fileName || "kirayahub_upload.jpg");
  var category = String(body.category || body.documentType || "photo");
  var label = String(body.label || body.flatId || "unit");
  var bytes = Utilities.base64Decode(base64);
  var blob = Utilities.newBlob(bytes, mimeType, originalName);
  var uploaded = uploadBlobToDrive_(
    { fieldName: category, fileName: originalName, mimeType: mimeType, blob: blob },
    body.folderId || DRIVE_FOLDER_ID,
    category,
    label
  );

  var logRes = withScriptLock_(function () {
    upsertRowDynamic_(SHEET_NAMES.UPLOADS, "DriveFileId", uploaded.fileId, {
      Timestamp: istIsoTimestamp_(),
      Category: category,
      Label: label,
      FileName: uploaded.fileName,
      MimeType: uploaded.mimeType,
      DriveFileId: uploaded.fileId,
      DriveViewUrl: uploaded.fileUrl,
      DirectImageUrl: uploaded.directUrl,
    });
    return { ok: true };
  });

  return {
    ok: true,
    data: {
      folderId: uploaded.folderId,
      fileId: uploaded.fileId,
      fileName: uploaded.fileName,
      fileUrl: uploaded.fileUrl,
      directUrl: uploaded.directUrl,
      sheetLogged: Boolean(logRes && logRes.ok),
    },
    folderId: uploaded.folderId,
    fileId: uploaded.fileId,
    fileName: uploaded.fileName,
    fileUrl: uploaded.fileUrl,
    directUrl: uploaded.directUrl,
    sheetLogged: Boolean(logRes && logRes.ok),
    message: "Uploaded to Google Drive successfully.",
  };
}

function getTargetFolder_(explicitFolderId) {
  var cleanId = String(explicitFolderId || "").trim();
  if (cleanId) {
    try {
      return DriveApp.getFolderById(cleanId);
    } catch (e) {
      // Fallback to auto-created folder
    }
  }
  var iter = DriveApp.getFoldersByName(DEFAULT_FOLDER_NAME);
  if (iter.hasNext()) return iter.next();
  return DriveApp.createFolder(DEFAULT_FOLDER_NAME);
}

function listDriveFolderFiles_(body) {
  var folderId = String((body && body.folderId) || DRIVE_FOLDER_ID || "").trim();
  var sinceMs = Number((body && body.sinceMs) || 0);
  var folder = getTargetFolder_(folderId);

  var logByFileId = {};
  try {
    var logRows = readRawSheetMaps_(SHEET_NAMES.UPLOADS);
    for (var r = 0; r < logRows.length; r++) {
      var n = logRows[r].norm;
      var loggedFileId = asString_(pickVal_(n, ["DriveFileId", "File_ID"]));
      if (loggedFileId) {
        logByFileId[loggedFileId] = {
          category: asString_(pickVal_(n, ["Category"])),
          label: asString_(pickVal_(n, ["Label"])),
          directUrl: asString_(pickVal_(n, ["DirectImageUrl"])),
        };
      }
    }
  } catch (e) {
    // Continue scanning Drive even if log lookup fails
  }

  var results = [];
  var maxFiles = 250;

  var scanFolder = function (currentFolder, folderLabel, depth) {
    if (results.length >= maxFiles) return;

    var filesIter = currentFolder.getFiles();
    while (filesIter.hasNext() && results.length < maxFiles) {
      var f = filesIter.next();
      if (f.isTrashed()) continue;

      var createdMs = f.getDateCreated() ? f.getDateCreated().getTime() : 0;
      var updatedMs = f.getLastUpdated() ? f.getLastUpdated().getTime() : createdMs;
      var latestMs = Math.max(createdMs, updatedMs);
      if (sinceMs > 0 && latestMs < sinceMs) continue;

      var fid = f.getId();
      var mimeType = String(f.getMimeType() || "");
      var fileName = String(f.getName() || "");

      if (
        mimeType.indexOf("image/") === 0 ||
        mimeType === "application/pdf" ||
        /\.(jpg|jpeg|png|webp|gif|heic|pdf)$/i.test(fileName)
      ) {
        try {
          if (f.getSharingAccess() !== DriveApp.Access.ANYONE_WITH_LINK) {
            f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
          }
        } catch (shareErr) {
          // Ignore if folder/domain restricts sharing changes
        }
      }

      var logMeta = logByFileId[fid] || {};
      var directUrl = logMeta.directUrl || "https://lh3.googleusercontent.com/d/" + fid;

      results.push({
        fileId: fid,
        fileName: fileName,
        mimeType: mimeType,
        fileUrl: f.getUrl(),
        directUrl: directUrl,
        createdTimeMs: createdMs,
        updatedTimeMs: updatedMs,
        folderName: folderLabel || "",
        category: logMeta.category || "",
        label: logMeta.label || "",
      });
    }

    if (depth < 2 && results.length < maxFiles) {
      var subIter = currentFolder.getFolders();
      while (subIter.hasNext() && results.length < maxFiles) {
        var sub = subIter.next();
        if (sub.isTrashed()) continue;
        var nextLabel = folderLabel ? folderLabel + " " + sub.getName() : sub.getName();
        scanFolder(sub, nextLabel, depth + 1);
      }
    }
  };

  scanFolder(folder, "", 0);

  results.sort(function (a, b) {
    return Math.max(b.updatedTimeMs, b.createdTimeMs) - Math.max(a.updatedTimeMs, a.createdTimeMs);
  });

  return {
    ok: true,
    data: {
      folderId: folder.getId(),
      folderName: folder.getName(),
      scannedAtMs: Date.now(),
      files: results,
    },
  };
}

function extractDriveFileIdFromInput_(urlOrId) {
  var raw = String(urlOrId || "").trim();
  if (!raw || raw.indexOf("data:") === 0 || raw.indexOf("blob:") === 0) return "";
  var pathMatch = /\/d\/([a-zA-Z0-9_-]{8,})/.exec(raw);
  if (pathMatch && pathMatch[1]) return pathMatch[1];
  var queryMatch = /[?&]id=([a-zA-Z0-9_-]{8,})/.exec(raw);
  if (queryMatch && queryMatch[1]) return queryMatch[1];
  if (!/[/:.?=&\s]/.test(raw) && /^[a-zA-Z0-9_-]{8,}$/.test(raw)) return raw;
  return "";
}

function deleteDriveFilePermanently_(body) {
  var fileId = extractDriveFileIdFromInput_(
    (body && (body.fileId || body.driveFileId || body.fileUrl || body.url)) || ""
  );
  if (!fileId) {
    return { ok: false, error: "Missing Google Drive fileId." };
  }

  var permanentlyDeleted = false;
  var trashed = false;
  try {
    if (typeof Drive !== "undefined" && Drive && Drive.Files) {
      if (typeof Drive.Files.remove === "function") {
        Drive.Files.remove(fileId);
        permanentlyDeleted = true;
      } else if (typeof Drive.Files.delete === "function") {
        Drive.Files.delete(fileId);
        permanentlyDeleted = true;
      }
    }
  } catch (advErr) {
    // Fall back to DriveApp trashing when Drive Advanced Service is not enabled
  }

  if (!permanentlyDeleted) {
    try {
      var driveFile = DriveApp.getFileById(fileId);
      driveFile.setTrashed(true);
      trashed = true;
    } catch (trashErr) {
      var msg = trashErr && trashErr.message ? trashErr.message : String(trashErr);
      if (msg.toLowerCase().indexOf("no item with the given id") === -1) {
        return { ok: false, error: "Unable to delete file from Google Drive: " + msg };
      }
    }
  }

  try {
    withScriptLock_(function () {
      deleteRowsByColumnValue_(SHEET_NAMES.UPLOADS, "DriveFileId", fileId);
    });
  } catch (logErr) {
    // Non-fatal if upload log row was already absent
  }

  return {
    ok: true,
    data: {
      fileId: fileId,
      permanentlyDeleted: permanentlyDeleted,
      trashed: trashed,
      message: permanentlyDeleted
        ? "File permanently deleted from Google Drive."
        : "File moved to Google Drive Trash.",
    },
  };
}

/* ============================================================================
 * SITE 2 ADMIN PANEL & FUTURE SITE 3 PORTAL SHEET HELPERS (STRICT NO-JSON)
 * ========================================================================== */

function utrPaymentToFields_(p, paymentId) {
  var proofFileId = extractDriveFileIdFromInput_(p.proofFileId || p.proofUrl || "");
  var proofUrl = String(p.proofUrl || "").trim();
  if (proofFileId && !proofUrl) {
    proofUrl = "https://lh3.googleusercontent.com/d/" + proofFileId;
  }
  return {
    Payment_ID: String(paymentId || p.id || ("UTR_" + Date.now())).trim(),
    Renter_Name: String(p.renterName || p.userName || "").trim(),
    Property_Name: String(p.propertyName || "").trim(),
    Flat_Name: String(p.flatName || "").trim(),
    Unique_ID: String(p.uniqueId || "").trim(),
    Amount: Number(p.amount || 0),
    UTR_Number: String(p.utrNumber || "").trim(),
    Billing_Month: String(p.billingMonth || "").trim(),
    Receipt_ID: String(p.receiptId || p.billId || "").trim(),
    Payment_Date: String(p.paymentDate || istDateString_()).trim(),
    Payment_Mode: String(p.paymentMode || "UPI").trim(),
    Proof_URL: proofUrl,
    Proof_File_ID: proofFileId,
    Status: String(p.status || "Pending").trim(),
    Rejection_Reason: String(p.rejectionReason || "").trim(),
    Target_Bill_ID: String(p.targetBillId || "").trim(),
    Verified_By: String(p.verifiedBy || "").trim(),
    Verified_At: String(p.verifiedAt || "").trim(),
    Notes: String(p.notes || "").trim(),
    Updated_At: istIsoTimestamp_(),
  };
}

function readUtrPayments_() {
  getOrCreateSheet_(SHEET_NAMES.UTR_PAYMENTS);
  var rows = readRawSheetMaps_(SHEET_NAMES.UTR_PAYMENTS);
  var out = [];
  for (var i = 0; i < rows.length; i++) {
    var n = rows[i].norm || {};
    var id = asString_(pickVal_(n, ["Payment_ID", "paymentId", "ID"]));
    if (!id) continue;
    var rawProofUrl = asString_(pickVal_(n, ["Proof_URL", "proofUrl"]));
    var rawProofFileId = asString_(pickVal_(n, ["Proof_File_ID", "proofFileId"]));
    var resolvedFileId = extractDriveFileIdFromInput_(rawProofFileId || rawProofUrl);
    var resolvedProofUrl = resolvedFileId
      ? "https://lh3.googleusercontent.com/d/" + resolvedFileId
      : rawProofUrl;
    out.push({
      id: id,
      paymentId: id,
      renterName: asString_(pickVal_(n, ["Renter_Name", "renterName", "User_Name"])),
      propertyName: asString_(pickVal_(n, ["Property_Name", "propertyName"])),
      flatName: asString_(pickVal_(n, ["Flat_Name", "flatName"])),
      uniqueId: asString_(pickVal_(n, ["Unique_ID", "Unique ID", "uniqueId"])),
      amount: asNumber_(pickVal_(n, ["Amount", "amount"]), 0),
      utrNumber: asString_(pickVal_(n, ["UTR_Number", "utrNumber"])),
      billingMonth: asString_(pickVal_(n, ["Billing_Month", "billingMonth"])),
      receiptId: asString_(pickVal_(n, ["Receipt_ID", "Bill_ID", "receiptId", "billId"])),
      paymentDate: asDateString_(pickVal_(n, ["Payment_Date", "paymentDate"])),
      paymentMode: asString_(pickVal_(n, ["Payment_Mode", "paymentMode"]), "UPI"),
      proofUrl: resolvedProofUrl,
      proofFileId: resolvedFileId,
      status: asString_(pickVal_(n, ["Status", "status"]), "Pending"),
      rejectionReason: asString_(pickVal_(n, ["Rejection_Reason", "rejectionReason"])),
      targetBillId: asString_(pickVal_(n, ["Target_Bill_ID", "targetBillId"])),
      verifiedBy: asString_(pickVal_(n, ["Verified_By", "verifiedBy"])),
      verifiedAt: asString_(pickVal_(n, ["Verified_At", "verifiedAt"])),
      notes: asString_(pickVal_(n, ["Notes", "notes"])),
      updatedAt: asString_(pickVal_(n, ["Updated_At", "updatedAt"])),
    });
  }
  out.reverse();
  return out;
}

function findUtrPaymentById_(paymentId) {
  var cleanId = String(paymentId || "").trim();
  if (!cleanId) return null;
  var list = readUtrPayments_();
  for (var i = 0; i < list.length; i++) {
    if (String(list[i].id || "").trim() === cleanId) return list[i];
  }
  return null;
}

function normalizeUtrMonthKey_(rawVal) {
  var s = String(rawVal || "").trim();
  if (!s) return "";
  var ym = /^(\d{4})-(\d{1,2})/.exec(s);
  if (ym) {
    return ym[1] + "-" + ("0" + ym[2]).slice(-2);
  }
  var monthNames = {
    january: "01", jan: "01",
    february: "02", feb: "02",
    march: "03", mar: "03",
    april: "04", apr: "04",
    may: "05",
    june: "06", jun: "06",
    july: "07", jul: "07",
    august: "08", aug: "08",
    september: "09", sep: "09", sept: "09",
    october: "10", oct: "10",
    november: "11", nov: "11",
    december: "12", dec: "12",
  };
  var tm = /^([A-Za-z]+)[,\s-]+(\d{4})$/.exec(s);
  if (tm) {
    var mm = monthNames[tm[1].toLowerCase()];
    if (mm) return tm[2] + "-" + mm;
  }
  return "";
}

function normUtrText_(v) {
  return String(v || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function findTargetBillForUtrRow_(utr) {
  var bills = readBills_();
  if (!bills || bills.length === 0) return null;

  var directBillId = String(utr.receiptId || utr.billId || utr.targetBillId || "").trim();
  if (directBillId) {
    for (var d = 0; d < bills.length; d++) {
      if (String(bills[d].id || "").trim() === directBillId) return bills[d];
    }
  }

  var utrUid = normalizeUniqueId_(utr.uniqueId || "");
  var utrRenter = normUtrText_(utr.renterName);
  var utrFlat = normUtrText_(utr.flatName);
  var utrProp = normUtrText_(utr.propertyName);

  var renterBills = [];
  for (var i = 0; i < bills.length; i++) {
    var b = bills[i];
    var bUid = normalizeUniqueId_(b.renterId || b.uniqueId || "");
    var matched = false;
    if (utrUid && bUid && utrUid === bUid) {
      matched = true;
    } else {
      var bRenter = normUtrText_(b.renterName);
      var bFlat = normUtrText_(b.flatName);
      var bProp = normUtrText_(b.propertyName);
      if (utrFlat && bFlat && utrFlat === bFlat) {
        if (!utrProp || !bProp || utrProp === bProp) {
          if (!utrRenter || !bRenter || utrRenter === bRenter) matched = true;
        }
      } else if (utrRenter && bRenter && utrRenter === bRenter) {
        if ((!utrProp || !bProp || utrProp === bProp) && (!utrFlat || !bFlat)) {
          matched = true;
        }
      }
    }
    if (matched) renterBills.push(b);
  }
  if (renterBills.length === 0) return null;

  var targetMonthKey = normalizeUtrMonthKey_(utr.billingMonth);
  var targetMonthText = normUtrText_(utr.billingMonth);
  if (targetMonthKey || targetMonthText) {
    var monthMatches = [];
    for (var m = 0; m < renterBills.length; m++) {
      var rb = renterBills[m];
      var bKey = normalizeUtrMonthKey_(rb.billingMonthKey || rb.billingMonth || rb.billingDate);
      if (targetMonthKey && bKey && bKey === targetMonthKey) {
        monthMatches.push(rb);
      } else if (targetMonthText && normUtrText_(rb.billingMonth) === targetMonthText) {
        monthMatches.push(rb);
      }
    }
    if (monthMatches.length > 0) {
      monthMatches.sort(function (a, b) {
        return Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0);
      });
      return monthMatches[0];
    }
  }

  renterBills.sort(function (a, b) {
    var ak = normalizeUtrMonthKey_(a.billingMonthKey || a.billingMonth || a.billingDate);
    var bk = normalizeUtrMonthKey_(b.billingMonthKey || b.billingMonth || b.billingDate);
    if (bk > ak) return 1;
    if (bk < ak) return -1;
    var dueA = Number(a.closingBalance || 0) > 0 ? 1 : 0;
    var dueB = Number(b.closingBalance || 0) > 0 ? 1 : 0;
    if (dueB !== dueA) return dueB - dueA;
    return Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0);
  });
  return renterBills[0];
}

function findInstallmentRowById_(instId) {
  var cleanId = String(instId || "").trim();
  if (!cleanId) return null;
  var rows = readRawSheetMaps_(SHEET_NAMES.BILL_INSTALLMENTS);
  for (var i = 0; i < rows.length; i++) {
    var n = rows[i].norm || {};
    var id = asString_(pickVal_(n, ["ID", "id"]));
    if (id === cleanId) {
      return {
        id: id,
        billId: asString_(pickVal_(n, ["Bill_ID", "billId"])),
        flatId: asString_(pickVal_(n, ["Flat_ID", "flatId"])),
        amount: asNumber_(pickVal_(n, ["Amount", "amount"]), 0),
        mode: asString_(pickVal_(n, ["Mode", "mode"]), "UPI"),
        date: asDateString_(pickVal_(n, ["Date", "date"])),
        note: asString_(pickVal_(n, ["Note", "note"])),
      };
    }
  }
  return null;
}

function approveUtrPaymentLocked_(body) {
  var approveId = String(body.paymentId || body.id || "").trim();
  if (!approveId) return { ok: false, error: "Missing paymentId." };

  var instId = "inst_utr_" + approveId;
  var existingUtr = findUtrPaymentById_(approveId);
  var existingInst = findInstallmentRowById_(instId);
  var forceReapply = body.forceReapply === true || String(body.forceReapply || "").toLowerCase() === "true";
  if (existingInst) {
    return {
      ok: true,
      alreadyApproved: true,
      id: approveId,
      targetBillId: String(existingInst.billId || (existingUtr && existingUtr.targetBillId) || ""),
      data: readUtrPayments_(),
      updatedBill: null,
    };
  }
  if (existingUtr && normUtrText_(existingUtr.status) === "approved" && !forceReapply) {
    return {
      ok: true,
      alreadyApproved: true,
      id: approveId,
      targetBillId: String(existingUtr.targetBillId || ""),
      data: readUtrPayments_(),
      updatedBill: null,
    };
  }

  var utrContext = {
    id: approveId,
    amount: Number((existingUtr && existingUtr.amount) || body.amount || 0),
    paymentMode: String((existingUtr && existingUtr.paymentMode) || body.paymentMode || "UPI").trim(),
    renterName: (existingUtr && existingUtr.renterName) || body.renterName || "",
    propertyName: (existingUtr && existingUtr.propertyName) || body.propertyName || "",
    flatName: (existingUtr && existingUtr.flatName) || body.flatName || "",
    uniqueId: (existingUtr && existingUtr.uniqueId) || body.uniqueId || "",
    billingMonth: (existingUtr && existingUtr.billingMonth) || body.billingMonth || "",
    receiptId: (existingUtr && existingUtr.receiptId) || body.appliedBillId || body.targetBillId || body.receiptId || body.billId || "",
    paymentDate: (existingUtr && existingUtr.paymentDate) || body.paymentDate || istDateString_(),
    utrNumber: (existingUtr && existingUtr.utrNumber) || body.utrNumber || "",
  };

  var nowIso = istIsoTimestamp_();
  var verifier = String(body.verifiedBy || body.reviewedBy || "Admin").trim() || "Admin";
  var targetBill = findTargetBillForUtrRow_(utrContext);
  var updatedBillObj = null;

  if (targetBill) {
    var approvedAmount = Math.max(0, Number(utrContext.amount || 0));
    var prevPaid = Math.max(0, Number(targetBill.totalAmountPaid || 0));
    var grandTotal = Math.round(Number(targetBill.grandTotalBilled || 0) * 100) / 100;
    var newPaid = Math.round((prevPaid + approvedAmount) * 100) / 100;
    var newDue = Math.round((grandTotal - newPaid) * 100) / 100;
    var newStatus = newDue <= 0 ? "Paid" : newPaid > 0 ? "Partially Paid" : "Due";
    var payDate = String(utrContext.paymentDate || targetBill.paymentDate || istDateString_()).trim();
    var modeNorm = normUtrText_(utrContext.paymentMode);
    var instMode = modeNorm === "cash" ? "Cash" : (modeNorm.indexOf("bank") !== -1 ? "Bank Transfer (UTR)" : "UPI (UTR)");

    upsertRowDynamic_(SHEET_NAMES.BILLS, "ID", targetBill.id, {
      ID: targetBill.id,
      Amount_Paid: newPaid,
      Closing_Balance: newDue,
      Status: newStatus,
      Payment_Mode: utrContext.paymentMode || targetBill.paymentMode || "UPI",
      Payment_Date: payDate,
      Updated_At: nowIso,
    });

    if (approvedAmount > 0) {
      upsertRowDynamic_(SHEET_NAMES.BILL_INSTALLMENTS, "ID", instId, {
        ID: instId,
        Bill_ID: targetBill.id,
        Flat_ID: String(targetBill.flatId || ""),
        Amount: approvedAmount,
        Mode: instMode,
        Date: payDate,
        Note: "UTR " + (utrContext.utrNumber || approveId) + " Approved",
        Updated_At: nowIso,
      });
    }

    SpreadsheetApp.flush();
    var refreshedBills = readBills_();
    for (var rb = 0; rb < refreshedBills.length; rb++) {
      if (String(refreshedBills[rb].id || "") === String(targetBill.id || "")) {
        updatedBillObj = refreshedBills[rb];
        break;
      }
    }
  }

  upsertRowDynamic_(SHEET_NAMES.UTR_PAYMENTS, "Payment_ID", approveId, {
    Payment_ID: approveId,
    Status: "Approved",
    Rejection_Reason: "",
    Target_Bill_ID: targetBill ? String(targetBill.id || "") : "",
    Verified_By: verifier,
    Verified_At: nowIso,
    Updated_At: nowIso,
  });

  SpreadsheetApp.flush();
  return {
    ok: true,
    id: approveId,
    targetBillId: targetBill ? String(targetBill.id || "") : "",
    updatedBill: updatedBillObj,
    data: readUtrPayments_(),
  };
}

function revertUtrPaymentLocked_(body) {
  var revertId = String(body.paymentId || body.id || "").trim();
  if (!revertId) return { ok: false, error: "Missing paymentId." };
  if (body.role && normUtrText_(body.role) !== "admin") {
    return { ok: false, error: "Only Admin can revert an approved UTR payment." };
  }

  var existingUtr = findUtrPaymentById_(revertId);
  var instId = "inst_utr_" + revertId;
  var existingInst = findInstallmentRowById_(instId);
  var nowIso = istIsoTimestamp_();

  var targetBillId = String(
    (existingInst && existingInst.billId) ||
    body.appliedBillId ||
    body.targetBillId ||
    (existingUtr && (existingUtr.targetBillId || existingUtr.receiptId)) ||
    body.receiptId ||
    body.billId ||
    ""
  ).trim();

  var shouldRevertBill = Boolean(existingInst || (existingUtr && normUtrText_(existingUtr.status) === "approved"));
  var revertedBillObj = null;

  if (existingInst) {
    deleteRowsByColumnValue_(SHEET_NAMES.BILL_INSTALLMENTS, "ID", instId);
  }

  if (shouldRevertBill && targetBillId) {
    SpreadsheetApp.flush();
    var allBills = readBills_();
    var targetBill = null;
    for (var i = 0; i < allBills.length; i++) {
      if (String(allBills[i].id || "").trim() === targetBillId) {
        targetBill = allBills[i];
        break;
      }
    }
    if (targetBill) {
      var revertAmount = Math.max(
        0,
        Number(
          (existingInst && existingInst.amount) ||
          body.appliedAmount ||
          (existingUtr && existingUtr.amount) ||
          0
        )
      );
      var prevPaid = Math.max(0, Number(targetBill.totalAmountPaid || 0));
      var grandTotal = Math.round(Number(targetBill.grandTotalBilled || 0) * 100) / 100;
      var newPaid = Math.max(0, Math.round((prevPaid - revertAmount) * 100) / 100);
      var newDue = Math.round((grandTotal - newPaid) * 100) / 100;
      var newStatus = newDue <= 0 ? "Paid" : newPaid > 0 ? "Partially Paid" : "Due";
      var remainingInsts = Array.isArray(targetBill.installments) ? targetBill.installments : [];
      var lastInst = remainingInsts.length > 0 ? remainingInsts[remainingInsts.length - 1] : null;
      var nextMode = lastInst ? String(lastInst.mode || targetBill.paymentMode || "").trim() : (newPaid <= 0 ? "" : String(targetBill.paymentMode || "").trim());
      var nextDate = lastInst ? String(lastInst.date || targetBill.paymentDate || "").trim() : (newPaid <= 0 ? "" : String(targetBill.paymentDate || "").trim());

      upsertRowDynamic_(SHEET_NAMES.BILLS, "ID", targetBill.id, {
        ID: targetBill.id,
        Amount_Paid: newPaid,
        Closing_Balance: newDue,
        Status: newStatus,
        Payment_Mode: nextMode,
        Payment_Date: nextDate,
        Updated_At: nowIso,
      });

      SpreadsheetApp.flush();
      var refreshedBills = readBills_();
      for (var rb = 0; rb < refreshedBills.length; rb++) {
        if (String(refreshedBills[rb].id || "") === String(targetBill.id || "")) {
          revertedBillObj = refreshedBills[rb];
          break;
        }
      }
    }
  }

  upsertRowDynamic_(SHEET_NAMES.UTR_PAYMENTS, "Payment_ID", revertId, {
    Payment_ID: revertId,
    Status: "Pending",
    Target_Bill_ID: "",
    Verified_By: "",
    Verified_At: "",
    Updated_At: nowIso,
  });

  SpreadsheetApp.flush();
  return {
    ok: true,
    id: revertId,
    revertedBillId: revertedBillObj ? String(revertedBillObj.id || "") : "",
    revertedBill: revertedBillObj,
    data: readUtrPayments_(),
  };
}

function rejectUtrPaymentLocked_(body) {
  var rejectId = String(body.paymentId || body.id || "").trim();
  if (!rejectId) return { ok: false, error: "Missing paymentId." };
  var reason = String(body.rejectionReason || body.reason || "").trim();
  if (!reason) {
    return { ok: false, error: "Rejection reason is required." };
  }
  var nowIso = istIsoTimestamp_();
  var verifier = String(body.verifiedBy || body.reviewedBy || "Admin").trim() || "Admin";
  // Strictly update ONLY UTRPayments; NEVER modify Bills/Receipts on rejection
  upsertRowDynamic_(SHEET_NAMES.UTR_PAYMENTS, "Payment_ID", rejectId, {
    Payment_ID: rejectId,
    Status: "Rejected",
    Rejection_Reason: reason,
    Verified_By: verifier,
    Verified_At: nowIso,
    Updated_At: nowIso,
  });
  return {
    ok: true,
    id: rejectId,
    rejectionReason: reason,
    data: readUtrPayments_(),
  };
}

function deleteUtrProofOnlyLocked_(body) {
  var paymentId = String(body.paymentId || body.id || "").trim();
  if (!paymentId) return { ok: false, error: "Missing paymentId." };
  var existingUtr = findUtrPaymentById_(paymentId);
  var rawFileId = String(body.proofFileId || (existingUtr ? existingUtr.proofFileId : "") || "").trim();
  var rawFileUrl = String(body.proofUrl || (existingUtr ? existingUtr.proofUrl : "") || "").trim();

  if (rawFileId || rawFileUrl) {
    try {
      deleteDriveFilePermanently_({
        fileId: rawFileId,
        fileUrl: rawFileUrl,
      });
    } catch (driveErr) {}
  }

  // Clear ONLY Proof_URL & Proof_File_ID without deleting the UTR entry
  upsertRowDynamic_(SHEET_NAMES.UTR_PAYMENTS, "Payment_ID", paymentId, {
    Payment_ID: paymentId,
    Proof_URL: "",
    Proof_File_ID: "",
    Updated_At: istIsoTimestamp_(),
  });

  return {
    ok: true,
    id: paymentId,
    data: readUtrPayments_(),
  };
}

function maintenanceTicketToFields_(t, ticketId) {
  return {
    Ticket_ID: String(ticketId || t.id || ("TKT_" + Date.now())).trim(),
    User_Name: String(t.userName || t.renterName || "").trim(),
    Property_Name: String(t.propertyName || "").trim(),
    Flat_Name: String(t.flatName || "").trim(),
    Unique_ID: String(t.uniqueId || "").trim(),
    Category: String(t.category || "General").trim(),
    Issue: String(t.issue || t.description || "").trim(),
    Priority: String(t.priority || "Normal").trim(),
    Status: String(t.status || "Open").trim(),
    Admin_Notes: String(t.adminNotes || "").trim(),
    Date: String(t.date || istDateString_()).trim(),
    Updated_At: istIsoTimestamp_(),
  };
}

function readMaintenanceTickets_() {
  getOrCreateSheet_(SHEET_NAMES.MAINTENANCE_TICKETS);
  var rows = readRawSheetMaps_(SHEET_NAMES.MAINTENANCE_TICKETS);
  var out = [];
  for (var i = 0; i < rows.length; i++) {
    var m = rows[i].map || {};
    var id = String(m.Ticket_ID || "").trim();
    if (!id) continue;
    out.push({
      id: id,
      ticketId: id,
      userName: String(m.User_Name || "").trim(),
      propertyName: String(m.Property_Name || "").trim(),
      flatName: String(m.Flat_Name || "").trim(),
      uniqueId: String(m.Unique_ID || "").trim(),
      category: String(m.Category || "General").trim(),
      issue: String(m.Issue || "").trim(),
      priority: String(m.Priority || "Normal").trim(),
      status: String(m.Status || "Open").trim(),
      adminNotes: String(m.Admin_Notes || "").trim(),
      date: String(m.Date || "").trim(),
      updatedAt: String(m.Updated_At || "").trim(),
    });
  }
  out.reverse();
  return out;
}

function contactSettingToFields_(c, scopeKey) {
  return {
    Scope_Key: String(scopeKey || c.scopeKey || "all").trim() || "all",
    Scope_Label: String(c.scopeLabel || "All Properties").trim(),
    Contact_Name: String(c.name || c.contactName || "").trim(),
    Primary_Phone: String(c.phone || c.primaryPhone || "").trim(),
    Email: String(c.email || "").trim(),
    Secondary_Phone: String(c.secondaryPhone || "").trim(),
    Address: String(c.address || "").trim(),
    Updated_By: String(c.updatedBy || "Admin").trim(),
    Updated_At: istIsoTimestamp_(),
  };
}

function readContactSettings_() {
  getOrCreateSheet_(SHEET_NAMES.CONTACT_SETTINGS);
  var rows = readRawSheetMaps_(SHEET_NAMES.CONTACT_SETTINGS);
  var out = [];
  for (var i = 0; i < rows.length; i++) {
    var m = rows[i].map || {};
    var key = String(m.Scope_Key || "").trim();
    if (!key) continue;
    out.push({
      scopeKey: key,
      scopeLabel: String(m.Scope_Label || "All Properties").trim(),
      name: String(m.Contact_Name || "").trim(),
      phone: String(m.Primary_Phone || "").trim(),
      email: String(m.Email || "").trim(),
      secondaryPhone: String(m.Secondary_Phone || "").trim(),
      address: String(m.Address || "").trim(),
      updatedBy: String(m.Updated_By || "").trim(),
      updatedAt: String(m.Updated_At || "").trim(),
    });
  }
  return out;
}

function getAdminPanelData_() {
  return {
    utrPayments: readUtrPayments_(),
    maintenanceTickets: readMaintenanceTickets_(),
    contactSettings: readContactSettings_(),
  };
}

/* ============================================================================
 * LAND RECORD (V2) & FIXED DEPOSIT (FD) — PURE ROW/COLUMN STORAGE
 * Strictly ZERO JSON strings stored in any cell.
 * ========================================================================== */

function serializeRateHistoryPipe_(list) {
  if (!Array.isArray(list) || list.length === 0) return "";
  return list
    .map(function (item) {
      var rate = Number((item && item.ratePerDecimal) || 0);
      var dt = String((item && item.changedAt) || "").trim();
      return rate + (dt ? " @ " + dt : "");
    })
    .join(" | ");
}

function parseRateHistoryPipe_(rawText) {
  var text = String(rawText || "").trim();
  if (!text) return [];
  return text
    .split("|")
    .map(function (seg) {
      var parts = String(seg || "").trim().split("@");
      var rate = Number(String(parts[0] || "").trim()) || 0;
      var dt = parts.length > 1 ? String(parts[1] || "").trim() : "";
      return { ratePerDecimal: rate, changedAt: dt };
    })
    .filter(function (x) { return x.ratePerDecimal >= 0; });
}

function landPlotV2ToFields_(p, plotId) {
  var bat = p && p.currentBataidar && p.currentBataidar.name ? p.currentBataidar : null;
  return {
    Plot_ID: String(plotId || p.id || ("PLT_" + Date.now())).trim(),
    Owner_Name: String(p.ownerName || "").trim(),
    Location: String(p.location || "").trim(),
    Location_Nickname: String(p.locationNickname || "").trim(),
    Area_Decimal: Number(p.areaDecimal || 0),
    Old_Khata_No: String(p.oldKhataNo || "").trim(),
    Old_Khesra_No: String(p.oldKhesraNo || "").trim(),
    New_Khata_No: String(p.newKhataNo || "").trim(),
    New_Khesra_No: String(p.newKhesraNo || "").trim(),
    Bataidar_Session_ID: bat ? String(bat.bataidarSessionId || "").trim() : "",
    Bataidar_Name: bat ? String(bat.name || "").trim() : "",
    Bataidar_Aadhaar: bat ? String(bat.aadhaar || "").trim() : "",
    Bataidar_Mobile: bat ? String(bat.mobile || "").trim() : "",
    Bataidar_Address: bat ? String(bat.address || "").trim() : "",
    Bataidar_Rate_Per_Decimal: bat ? Number(bat.ratePerDecimal || 0) : 0,
    Bataidar_Notes: bat ? String(bat.notes || "").trim() : "",
    Bataidar_Rate_History: bat ? serializeRateHistoryPipe_(bat.rateHistory) : "",
    Bataidar_Assigned_At: bat ? String(bat.assignedAt || "").trim() : "",
    Created_At: String(p.createdAt || istIsoTimestamp_()).trim(),
    Updated_At: String(p.updatedAt || istIsoTimestamp_()).trim(),
  };
}

function readLandPlotsV2_() {
  getOrCreateSheet_(SHEET_NAMES.LAND_PLOTS);
  var rows = readRawSheetMaps_(SHEET_NAMES.LAND_PLOTS);
  var out = [];
  for (var i = 0; i < rows.length; i++) {
    var m = rows[i].map || {};
    var id = String(m.Plot_ID || "").trim();
    if (!id) continue;
    var batName = String(m.Bataidar_Name || "").trim();
    var currentBataidar = batName
      ? {
          bataidarSessionId: String(m.Bataidar_Session_ID || ("BAT_" + id)).trim(),
          name: batName,
          aadhaar: String(m.Bataidar_Aadhaar || "").trim(),
          mobile: String(m.Bataidar_Mobile || "").trim(),
          address: String(m.Bataidar_Address || "").trim(),
          ratePerDecimal: Number(m.Bataidar_Rate_Per_Decimal || 0),
          notes: String(m.Bataidar_Notes || "").trim(),
          rateHistory: parseRateHistoryPipe_(m.Bataidar_Rate_History),
          assignedAt: String(m.Bataidar_Assigned_At || "").trim(),
        }
      : null;
    out.push({
      id: id,
      plotId: id,
      ownerName: String(m.Owner_Name || "").trim(),
      location: String(m.Location || "").trim(),
      locationNickname: String(m.Location_Nickname || "").trim(),
      areaDecimal: Number(m.Area_Decimal || 0),
      oldKhataNo: String(m.Old_Khata_No || "").trim(),
      oldKhesraNo: String(m.Old_Khesra_No || "").trim(),
      newKhataNo: String(m.New_Khata_No || "").trim(),
      newKhesraNo: String(m.New_Khesra_No || "").trim(),
      currentBataidar: currentBataidar,
      createdAt: String(m.Created_At || "").trim(),
      updatedAt: String(m.Updated_At || "").trim(),
    });
  }
  out.reverse();
  return out;
}

function landReceiptV2ToFields_(r, receiptId) {
  return {
    Receipt_ID: String(receiptId || r.id || ("RCPT_" + Date.now())).trim(),
    Plot_ID: String(r.plotId || "").trim(),
    Bataidar_Session_ID: String(r.bataidarSessionId || "").trim(),
    Bataidar_Name: String(r.bataidarNameSnapshot || r.bataidarName || "").trim(),
    Bataidar_Mobile: String(r.bataidarMobileSnapshot || r.bataidarMobile || "").trim(),
    Period_Label: String(r.periodLabel || "").trim(),
    Payment_Date: String(r.paymentDate || "").trim(),
    Payment_Mode: String(r.paymentMode || "").trim(),
    Payment_Status: String(r.paymentStatus || "Paid").trim(),
    Plot_Area_Decimal_Snapshot: Number(r.plotAreaDecimalSnapshot || 0),
    Rate_Per_Decimal_Snapshot: Number(r.ratePerDecimalSnapshot || 0),
    Total_Bill_Amount: Number(r.totalBillAmount || 0),
    Amount_Paid: Number(r.amountPaid || 0),
    Due_Amount: Number(r.dueAmount || 0),
    Advance_Amount: Number(r.advanceAmount || 0),
    Balance_Type: String(r.balanceType || "Paid").trim(),
    Balance_Amount: Number(r.balanceAmount || 0),
    Created_At: String(r.createdAt || istIsoTimestamp_()).trim(),
    Created_At_Ms: Number(r.createdAtMs || Date.now()),
    Updated_At: String(r.updatedAt || istIsoTimestamp_()).trim(),
  };
}

function readLandReceiptsV2_() {
  getOrCreateSheet_(SHEET_NAMES.LAND_RECEIPTS);
  var rows = readRawSheetMaps_(SHEET_NAMES.LAND_RECEIPTS);
  var out = [];
  for (var i = 0; i < rows.length; i++) {
    var m = rows[i].map || {};
    var id = String(m.Receipt_ID || "").trim();
    if (!id) continue;
    out.push({
      id: id,
      plotId: String(m.Plot_ID || "").trim(),
      bataidarSessionId: String(m.Bataidar_Session_ID || "").trim(),
      bataidarNameSnapshot: String(m.Bataidar_Name || "").trim(),
      bataidarMobileSnapshot: String(m.Bataidar_Mobile || "").trim(),
      periodLabel: String(m.Period_Label || "").trim(),
      paymentDate: String(m.Payment_Date || "").trim(),
      paymentMode: String(m.Payment_Mode || "").trim(),
      paymentStatus: String(m.Payment_Status || "Paid").trim(),
      plotAreaDecimalSnapshot: Number(m.Plot_Area_Decimal_Snapshot || 0),
      ratePerDecimalSnapshot: Number(m.Rate_Per_Decimal_Snapshot || 0),
      totalBillAmount: Number(m.Total_Bill_Amount || 0),
      amountPaid: Number(m.Amount_Paid || 0),
      dueAmount: Number(m.Due_Amount || 0),
      advanceAmount: Number(m.Advance_Amount || 0),
      balanceType: String(m.Balance_Type || "Paid").trim(),
      balanceAmount: Number(m.Balance_Amount || 0),
      createdAt: String(m.Created_At || "").trim(),
      createdAtMs: Number(m.Created_At_Ms || 0),
      updatedAt: String(m.Updated_At || "").trim(),
    });
  }
  out.reverse();
  return out;
}

function formerBataidarV2ToFields_(f, archiveId) {
  return {
    Archive_ID: String(archiveId || f.id || ("FBAT_" + Date.now())).trim(),
    Bataidar_Session_ID: String(f.bataidarSessionId || "").trim(),
    Plot_ID: String(f.plotId || "").trim(),
    Plot_Owner_Name: String(f.plotOwnerName || "").trim(),
    Plot_Location: String(f.plotLocation || "").trim(),
    Plot_Nickname: String(f.plotNickname || "").trim(),
    Area_Decimal: Number(f.areaDecimal || 0),
    Bataidar_Name: String(f.name || "").trim(),
    Aadhaar_Number: String(f.aadhaar || "").trim(),
    Mobile_Number: String(f.mobile || "").trim(),
    Address: String(f.address || "").trim(),
    Notes: String(f.notes || "").trim(),
    Last_Rate_Per_Decimal: Number(f.lastRatePerDecimal || 0),
    Rate_History: serializeRateHistoryPipe_(f.rateHistory),
    Total_Billed: Number(f.totalBilled || 0),
    Total_Paid: Number(f.totalPaid || 0),
    Due_Amount: Number(f.dueAmount || 0),
    Advance_Amount: Number(f.advanceAmount || 0),
    Balance_Type: String(f.balanceType || "Settled").trim(),
    Receipt_Count: Number(f.receiptCount || 0),
    Assigned_At: String(f.assignedAt || "").trim(),
    Removed_At: String(f.removedAt || "").trim(),
    Removed_At_Ms: Number(f.removedAtMs || Date.now()),
  };
}

function readFormerBataidarsV2_() {
  getOrCreateSheet_(SHEET_NAMES.FORMER_BATAIDARS);
  var rows = readRawSheetMaps_(SHEET_NAMES.FORMER_BATAIDARS);
  var out = [];
  for (var i = 0; i < rows.length; i++) {
    var m = rows[i].map || {};
    var id = String(m.Archive_ID || "").trim();
    if (!id) continue;
    out.push({
      id: id,
      bataidarSessionId: String(m.Bataidar_Session_ID || "").trim(),
      plotId: String(m.Plot_ID || "").trim(),
      plotOwnerName: String(m.Plot_Owner_Name || "").trim(),
      plotLocation: String(m.Plot_Location || "").trim(),
      plotNickname: String(m.Plot_Nickname || "").trim(),
      areaDecimal: Number(m.Area_Decimal || 0),
      name: String(m.Bataidar_Name || "").trim(),
      aadhaar: String(m.Aadhaar_Number || "").trim(),
      mobile: String(m.Mobile_Number || "").trim(),
      address: String(m.Address || "").trim(),
      notes: String(m.Notes || "").trim(),
      lastRatePerDecimal: Number(m.Last_Rate_Per_Decimal || 0),
      rateHistory: parseRateHistoryPipe_(m.Rate_History),
      totalBilled: Number(m.Total_Billed || 0),
      totalPaid: Number(m.Total_Paid || 0),
      dueAmount: Number(m.Due_Amount || 0),
      advanceAmount: Number(m.Advance_Amount || 0),
      balanceType: String(m.Balance_Type || "Settled").trim(),
      receiptCount: Number(m.Receipt_Count || 0),
      assignedAt: String(m.Assigned_At || "").trim(),
      removedAt: String(m.Removed_At || "").trim(),
      removedAtMs: Number(m.Removed_At_Ms || 0),
    });
  }
  out.reverse();
  return out;
}

function fdPortfolioToFields_(e, entryId) {
  return {
    Entry_ID: String(entryId || e.id || ("FD_" + Date.now())).trim(),
    Source_Place: String(e.sourcePlace || "General").trim(),
    Utilization_Category: String(e.utilizationCategory || "Saving / Fixed Deposit (FD)").trim(),
    Purpose: String(e.purpose || "").trim(),
    Initial_Amount: Number(e.initialAmount || 0),
    Start_Date: String(e.startDate || istDateString_()).trim(),
    Interest_Rate: Number(e.interestRate || 0),
    Tenure_Years: Number(e.tenureYears || 0),
    Projected_Maturity: Number(e.projectedMaturity || e.initialAmount || 0),
    Notes: String(e.notes || "").trim(),
    Created_At: String(e.createdAt || istIsoTimestamp_()).trim(),
  };
}

function readFdPortfolio_() {
  getOrCreateSheet_(SHEET_NAMES.FD_PORTFOLIO);
  var rows = readRawSheetMaps_(SHEET_NAMES.FD_PORTFOLIO);
  var out = [];
  for (var i = 0; i < rows.length; i++) {
    var m = rows[i].map || {};
    var id = String(m.Entry_ID || "").trim();
    if (!id) continue;
    out.push({
      id: id,
      entryId: id,
      sourcePlace: String(m.Source_Place || "General").trim(),
      utilizationCategory: String(m.Utilization_Category || "Saving / Fixed Deposit (FD)").trim(),
      purpose: String(m.Purpose || "").trim(),
      initialAmount: Number(m.Initial_Amount || 0),
      startDate: String(m.Start_Date || "").trim(),
      interestRate: Number(m.Interest_Rate || 0),
      tenureYears: Number(m.Tenure_Years || 0),
      projectedMaturity: Number(m.Projected_Maturity || 0),
      notes: String(m.Notes || "").trim(),
      createdAt: String(m.Created_At || "").trim(),
    });
  }
  out.reverse();
  return out;
}

function getLandAndFdData_() {
  return {
    schemaVersion: "land_v2",
    landPlots: readLandPlotsV2_(),
    landReceipts: readLandReceiptsV2_(),
    formerBataidars: readFormerBataidarsV2_(),
    fdPortfolio: readFdPortfolio_(),
  };
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function escapeHtmlForEmail_(val) {
  return String(val == null ? "" : val)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function handlePasswordRecoveryEmail_(body) {
  var type = String((body && body.type) || "").trim().toLowerCase();
  var email = String((body && body.email) || "").trim().toLowerCase();

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return { ok: false, error: "Invalid recipient email address." };
  }

  if (type === "otp") {
    var otp = String((body && body.otp) || "").trim();
    if (!/^\d{6}$/.test(otp)) {
      return { ok: false, error: "Invalid 6-digit OTP." };
    }
    var safeOtp = escapeHtmlForEmail_(otp);
    MailApp.sendEmail({
      to: email,
      name: "KirayaHub",
      subject: "KirayaHub Password Reset OTP: " + otp,
      body:
        "Hello,\n\nYour KirayaHub password reset OTP is: " +
        otp +
        "\n\nThis OTP is valid for 5 minutes. If you did not request a password reset, please ignore this email.\n\n— KirayaHub",
      htmlBody:
        '<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e4e8e6;border-radius:12px;color:#1a2221;">' +
        '<h2 style="margin:0 0 8px;color:#c44b16;">KirayaHub Password Recovery</h2>' +
        '<p style="margin:0 0 16px;font-size:14px;color:#465350;">Use the 6-digit verification code below to continue resetting your password:</p>' +
        '<div style="font-size:28px;font-weight:700;letter-spacing:8px;text-align:center;padding:16px;background:#f7f8f6;border:1px solid #e4e8e6;border-radius:10px;color:#1a2221;">' +
        safeOtp +
        "</div>" +
        '<p style="margin:16px 0 0;font-size:13px;color:#5d6b68;">This OTP is valid for <strong>5 minutes</strong>. If you did not request this, you can safely ignore this email.</p>' +
        "</div>",
    });
    return { ok: true, type: "otp", email: email };
  }

  if (type === "link") {
    var link = String((body && body.link) || "").trim();
    if (link && !/[?&]email=/i.test(link)) {
      link += (link.indexOf("?") === -1 ? "?" : (/[?&]$/.test(link) ? "" : "&")) + "email=" + encodeURIComponent(email);
    }
    if (!/^https:\/\/[a-zA-Z0-9._~:/?#[\]@!$&'()*+,;=%-]+$/.test(link)) {
      return { ok: false, error: "Invalid password reset link." };
    }
    var safeLink = escapeHtmlForEmail_(link);
    MailApp.sendEmail({
      to: email,
      name: "KirayaHub",
      subject: "KirayaHub Password Reset Link (Valid for 15 Minutes)",
      body:
        "Hello,\n\nYour OTP has been verified. Use the link below within 15 minutes to set a new password:\n\n" +
        link +
        "\n\nIf you did not request this, please ignore this email.\n\n— KirayaHub",
      htmlBody:
        '<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e4e8e6;border-radius:12px;color:#1a2221;">' +
        '<h2 style="margin:0 0 8px;color:#c44b16;">Reset Your KirayaHub Password</h2>' +
        '<p style="margin:0 0 18px;font-size:14px;color:#465350;">Your OTP was verified. Click the button below within <strong>15 minutes</strong> to choose a new password:</p>' +
        '<p style="margin:0 0 18px;text-align:center;">' +
        '<a href="' +
        safeLink +
        '" style="display:inline-block;padding:12px 24px;background:#c44b16;color:#ffffff;text-decoration:none;font-weight:600;border-radius:10px;font-size:14px;">Reset Password</a>' +
        "</p>" +
        '<p style="margin:0;font-size:12px;color:#5d6b68;word-break:break-all;">Or copy and open this link:<br/>' +
        safeLink +
        "</p>" +
        "</div>",
    });
    return { ok: true, type: "link", email: email };
  }

  return { ok: false, error: "Unsupported recovery email type." };
}

