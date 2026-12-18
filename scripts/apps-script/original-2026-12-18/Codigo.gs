/*********************************
 * CONFIGURAÇÕES
 *********************************/
const FOLDER_ID_TMP        = 'ID_DA_PASTA_TEMPORARIA_NO_DRIVE'; // valor real só na planilha
const TARGET_SPREADSHEET_ID = 'ID_DA_PLANILHA_CREDITO_DISPONIVEL'; // valor real só na planilha
const TARGET_SHEET_NAME    = 'CREDITO_COMAE';
const EMAIL_SUBJECT        = 'CREDITO_COMAE';
const LOOKBACK_DAYS        = 120;
const TRIGGER_HOUR         = 8;

/*********************************
 * FUNÇÃO PRINCIPAL (RODAR / GATILHO)
 *********************************/
function atualizarCreditoCOMAE() {
  const ss  = SpreadsheetApp.openById(TARGET_SPREADSHEET_ID);
  const msg = findLatestMessageWithExcel_(EMAIL_SUBJECT, LOOKBACK_DAYS);

  if (!msg) {
    Logger.log(`Nenhuma mensagem com anexo Excel encontrada para "${EMAIL_SUBJECT}" nos últimos ${LOOKBACK_DAYS} dias.`);
    Logger.log(`Dica: rode diagnosticar() para ver os assuntos encontrados.`);
    return;
  }

  Logger.log(`Mensagem escolhida: ${msg.getDate()} | ${msg.getSubject()}`);

  const attachment = pickFirstExcelAttachment_(msg.getAttachments());
  if (!attachment) {
    Logger.log('Mensagem encontrada não possui .xlsx/.xls.');
    return;
  }

  Logger.log('Anexo: ' + attachment.getName());

  const tempId   = convertExcelToGoogleSheet_(attachment);
  const tempSS   = SpreadsheetApp.openById(tempId);
  const data     = tempSS.getSheets()[0].getDataRange().getValues();

  if (!data || data.length === 0) {
    Logger.log('Planilha temporária sem dados.');
    trashFile_(tempId);
    return;
  }

  let sheet = ss.getSheetByName(TARGET_SHEET_NAME);
  if (!sheet) sheet = ss.insertSheet(TARGET_SHEET_NAME);

  sheet.clearContents();
  sheet.getRange(1, 1, data.length, data[0].length).setValues(data);

  Logger.log(`OK: "${TARGET_SHEET_NAME}" atualizada com ${data.length} linhas e ${data[0].length} colunas.`);

  trashFile_(tempId);
}

/*********************************
 * CRIAR GATILHO DIÁRIO (rode 1x)
 *********************************/
function criarGatilho() {
  const already = ScriptApp.getProjectTriggers()
    .some(t => t.getHandlerFunction() === 'atualizarCreditoCOMAE');

  if (already) {
    Logger.log('Gatilho já existe para atualizarCreditoCOMAE().');
    return;
  }

  ScriptApp.newTrigger('atualizarCreditoCOMAE')
    .timeBased()
    .everyDays(1)
    .atHour(TRIGGER_HOUR)
    .create();

  Logger.log(`Gatilho criado: atualizarCreditoCOMAE() todo dia às ${TRIGGER_HOUR}:00`);
}

/*********************************
 * DIAGNÓSTICO — lista assuntos encontrados
 *********************************/
function diagnosticar() {
  const q = `in:anywhere has:attachment newer_than:${LOOKBACK_DAYS}d ${removeAccents_(EMAIL_SUBJECT)}`;
  const threads = GmailApp.search(q, 0, 30);

  Logger.log('Query: ' + q);
  Logger.log('Threads encontrados: ' + threads.length);

  threads.forEach((t, i) => {
    const msg = t.getMessages().slice(-1)[0];
    Logger.log(`#${i + 1} | ${msg.getDate()} | ${msg.getSubject()}`);
  });
}

/*********************************
 * HELPERS — GMAIL
 *********************************/
function findLatestMessageWithExcel_(subject, days) {
  const subjectSemAcento = removeAccents_(subject);

  const queries = [
    `in:anywhere has:attachment newer_than:${days}d subject:"${subject}"`,
    `in:anywhere has:attachment newer_than:${days}d subject:"${subjectSemAcento}"`,
    `in:anywhere has:attachment newer_than:${days}d "${subject}"`,
    `in:anywhere has:attachment newer_than:${days}d "${subjectSemAcento}"`
  ];

  let latestMsg  = null;
  let latestTime = 0;

  for (const q of queries) {
    const threads = GmailApp.search(q, 0, 50);
    Logger.log(`Query: ${q} | threads: ${threads.length}`);

    threads.forEach(thread => {
      thread.getMessages().forEach(msg => {
        const t = msg.getDate().getTime();
        if (t <= latestTime) return;

        const temExcel = msg.getAttachments().some(att => {
          const n = (att.getName() || '').toLowerCase();
          return n.endsWith('.xlsx') || n.endsWith('.xls');
        });

        if (temExcel) { latestTime = t; latestMsg = msg; }
      });
    });

    if (latestMsg) break;
  }

  return latestMsg;
}

function pickFirstExcelAttachment_(attachments) {
  for (const att of attachments) {
    const n = (att.getName() || '').toLowerCase();
    if (n.endsWith('.xlsx') || n.endsWith('.xls')) return att;
  }
  return null;
}

/*********************************
 * CONVERSÃO — Excel → Google Sheets (Drive v3)
 *********************************/
function convertExcelToGoogleSheet_(attachment) {
  const ts   = new Date().toISOString().replace(/[:.]/g, '-');
  const name = `TMP_COMAE_${ts}`;
  const lower = (attachment.getName() || '').toLowerCase();
  const blob  = attachment.copyBlob();

  blob.setContentType(
    lower.endsWith('.xlsx')
      ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      : 'application/vnd.ms-excel'
  );
  blob.setName(name + (lower.endsWith('.xls') ? '.xls' : '.xlsx'));

  const meta = {
    name    : name,
    parents : [FOLDER_ID_TMP],
    mimeType: 'application/vnd.google-apps.spreadsheet'
  };

  try {
    const created = Drive.Files.create(meta, blob, { supportsAllDrives: true });
    Logger.log('Temporário criado: ' + created.id);
    return created.id;
  } catch (e) {
    Logger.log('Erro na conversão: ' + (e.message || e));
    const fallback = DriveApp.getFolderById(FOLDER_ID_TMP).createFile(blob);
    Logger.log('Excel bruto salvo na pasta (ID): ' + fallback.getId());
    throw e;
  }
}

/*********************************
 * HELPERS — ARQUIVO / TEXTO
 *********************************/
function trashFile_(fileId) {
  try {
    DriveApp.getFileById(fileId).setTrashed(true);
    Logger.log('Temporário descartado: ' + fileId);
  } catch (e) {
    Logger.log('Erro ao descartar temporário: ' + e);
  }
}

function removeAccents_(s) {
  return (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}