/**
 * รายงานความพร้อม กฟส.จอมพระ — Google Apps Script Web App
 * โฟลเดอร์: Wep_APP / รายงานความพร้อม กฟส.จอมพระ
 */
var CFG = {
  ROOT_ID: '1jkDoNWz9Etp-jJ-6YO0Hp0JWKN1hdHlB',   // รายงานความพร้อม กฟส.จอมพระ
  IMG_ID: '1wGnIhRJpJTcw1n8rqVRTd3akt3tseCbA',    // รูปภาพ (รูปปัจจุบัน ชื่อ <slot>.jpg)
  PDF_ID: '1Oeor_3Ae4N3GSULnI9L_aMuQuMClofH1',    // PDF ที่ส่งออก
  LOG_ID: '17rVY-VeYeK-9dLL_AhuZZR-FBd0J54UPvY8gNbbnFm0', // ประวัติการส่งออก
  OLD_NAME: 'รูปเก่า'
};
var SLOTS = ['cover','duty1','duty2','comm1','comm2','park','truck','spare','store','form'];
var SLOT_NAME = {cover:'รูปอาคาร', duty1:'ห้องเวร 1', duty2:'ห้องเวร 2', comm1:'อุปกรณ์สื่อสาร 1', comm2:'อุปกรณ์สื่อสาร 2',
  park:'ที่จอดรถ', truck:'รถแก้ไฟ', spare:'อุปกรณ์ประจำรถ', store:'ห้องเก็บอุปกรณ์', form:'ใบรับ-ส่งมอบเวร'};
var HEAD = ['เวลาที่ส่งออก','วันที่รายงาน','ชื่อไฟล์','ลิงก์ PDF','รูปที่เปลี่ยนจากครั้งก่อน','ผู้ส่งออก','ขนาด (KB)'];

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('รายงานความพร้อม กฟส.จอมพระ')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function props_() { return PropertiesService.getScriptProperties(); }
function imgFolder_() { return DriveApp.getFolderById(CFG.IMG_ID); }
function oldFolder_() {
  var f = imgFolder_(), it = f.getFoldersByName(CFG.OLD_NAME);
  return it.hasNext() ? it.next() : f.createFolder(CFG.OLD_NAME);
}
function current_(slot) {
  var it = imgFolder_().getFilesByName(slot + '.jpg');
  return it.hasNext() ? it.next() : null;
}
function dataUrl_(file) {
  var b = file.getBlob();
  return 'data:' + (b.getContentType() || 'image/jpeg') + ';base64,' + Utilities.base64Encode(b.getBytes());
}
function changed_() { return JSON.parse(props_().getProperty('changed') || '[]'); }
function sheet_() {
  var sh = SpreadsheetApp.openById(CFG.LOG_ID).getSheets()[0];
  if (sh.getLastRow() === 0) sh.appendRow(HEAD);
  return sh;
}
function stamp_(d) {
  return Utilities.formatDate(d, 'Asia/Bangkok', 'dd/MM/') + (Number(Utilities.formatDate(d, 'Asia/Bangkok', 'yyyy')) + 543) +
    Utilities.formatDate(d, 'Asia/Bangkok', ' HH:mm:ss');
}

/** โหลดทุกอย่างที่หน้าเว็บต้องใช้ */
function getState() {
  var images = {}, hasOld = {}, olds = {};
  var it = oldFolder_().getFiles();
  while (it.hasNext()) { var n = it.next().getName(); olds[n.split('__')[0]] = true; }
  SLOTS.forEach(function (s) { var f = current_(s); images[s] = f ? dataUrl_(f) : ''; hasOld[s] = !!olds[s]; });
  return {
    images: images, hasOld: hasOld, changed: changed_(),
    captions: JSON.parse(props_().getProperty('captions') || '{}'),
    history: getHistory(), folderUrl: DriveApp.getFolderById(CFG.ROOT_ID).getUrl()
  };
}

/** รายการรูปปัจจุบัน (ไม่ส่งตัวรูป) — เร็ว ใช้ตรวจว่ารูปไหนเปลี่ยน */
function getManifest() {
  var files = {}, hasOld = {}, olds = {};
  var it = oldFolder_().getFiles();
  while (it.hasNext()) { olds[it.next().getName().split('__')[0]] = true; }
  var cur = imgFolder_().getFiles();
  while (cur.hasNext()) {
    var f = cur.next(), n = f.getName().replace(/\.jpg$/, '');
    if (SLOTS.indexOf(n) >= 0) files[n] = {id: f.getId(), t: f.getLastUpdated().getTime()};
  }
  SLOTS.forEach(function (s) { hasOld[s] = !!olds[s]; });
  return {files: files, hasOld: hasOld, changed: changed_(), folderUrl: 'https://drive.google.com/drive/folders/' + CFG.ROOT_ID};
}

/** รูปเดียว (หน้าเว็บเรียกพร้อมกันหลายรูป) */
function getImage(slot) {
  if (SLOTS.indexOf(slot) < 0) throw new Error('slot');
  var f = current_(slot);
  return f ? {id: f.getId(), t: f.getLastUpdated().getTime(), data: dataUrl_(f)} : null;
}

/** เปลี่ยนรูป: ย้ายรูปเดิมไปโฟลเดอร์ "รูปเก่า" แล้วบันทึกรูปใหม่เป็นรูปปัจจุบัน */
function setImage(slot, dataUrl) {
  if (SLOTS.indexOf(slot) < 0) throw new Error('slot');
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var old = current_(slot);
    if (old) {
      old.setName(slot + '__' + Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyyMMdd-HHmmss') + '.jpg');
      old.moveTo(oldFolder_());
    }
    var bytes = Utilities.base64Decode(dataUrl.split(',')[1]);
    var nf = imgFolder_().createFile(Utilities.newBlob(bytes, 'image/jpeg', slot + '.jpg'));
    var ch = changed_(); if (ch.indexOf(slot) < 0) ch.push(slot);
    props_().setProperty('changed', JSON.stringify(ch));
    return {ok: true, hasOld: true, id: nf.getId(), t: nf.getLastUpdated().getTime()};
  } finally { lock.releaseLock(); }
}

/** ย้อนกลับไปใช้รูปก่อนหน้า (ล่าสุดในโฟลเดอร์ "รูปเก่า") */
function restoreImage(slot) {
  if (SLOTS.indexOf(slot) < 0) throw new Error('slot');
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var latest = null, it = oldFolder_().getFiles(), more = 0;
    while (it.hasNext()) {
      var f = it.next();
      if (f.getName().indexOf(slot + '__') !== 0) continue;
      more++;
      if (!latest || f.getName() > latest.getName()) latest = f;
    }
    if (!latest) return {ok: false};
    var cur = current_(slot); if (cur) cur.setTrashed(true);
    latest.setName(slot + '.jpg'); latest.moveTo(imgFolder_());
    return {ok: true, image: dataUrl_(latest), hasOld: more > 1, id: latest.getId(), t: latest.getLastUpdated().getTime()};
  } finally { lock.releaseLock(); }
}

function saveCaptions(obj) { props_().setProperty('captions', JSON.stringify(obj || {})); return true; }

/** บันทึก PDF ลง Drive และเก็บประวัติการส่งออก */
function savePdf(base64, filename, reportDate) {
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    var blob = Utilities.newBlob(Utilities.base64Decode(base64), 'application/pdf', filename);
    var file = DriveApp.getFolderById(CFG.PDF_ID).createFile(blob);
    var ch = changed_().map(function (s) { return SLOT_NAME[s] || s; });
    var who = '';
    try { who = Session.getActiveUser().getEmail(); } catch (e) {}
    sheet_().appendRow([stamp_(new Date()), reportDate, filename, file.getUrl(), ch.length ? ch.join(', ') : 'ไม่มี (ใช้รูปเดิม)', who || '-', Math.round(blob.getBytes().length / 1024)]);
    props_().setProperty('changed', '[]');
    return {url: file.getUrl(), history: getHistory()};
  } finally { lock.releaseLock(); }
}

function getHistory() {
  var sh = sheet_(), n = sh.getLastRow();
  if (n < 2) return [];
  var start = Math.max(2, n - 49);
  return sh.getRange(start, 1, n - start + 1, HEAD.length).getDisplayValues().reverse();
}

/** API สำหรับหน้าเว็บภายนอก (GitHub Pages + Supabase) — POST body: {"fn":"...","args":[...]} */
var API = {getManifest: getManifest, getImage: getImage, getState: getState, setImage: setImage, restoreImage: restoreImage, saveCaptions: saveCaptions, savePdf: savePdf, getHistory: getHistory};
function doPost(e) {
  var out;
  try {
    var req = JSON.parse(e.postData.contents);
    if (!API.hasOwnProperty(req.fn)) throw new Error('unknown fn');
    out = {ok: true, data: API[req.fn].apply(null, req.args || [])};
  } catch (err) {
    out = {ok: false, error: String(err && err.message || err)};
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}
