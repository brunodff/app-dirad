function pushCreditoComae() {
  var aba = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('CREDITO_COMAE');
  if (!aba) { Logger.log('[CREDITO_COMAE] Aba não encontrada.'); return; }

  var linhas = aba.getRange(1, 1, aba.getLastRow(), 18).getDisplayValues();
  var json   = JSON.stringify(linhas);
  var hash   = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, json));

  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('CREDITO_COMAE_HASH') === hash) {
    Logger.log('[CREDITO_COMAE] Sem mudanças — nada a enviar.');
    return;
  }

  var resp = UrlFetchApp.fetch('https://comaegerencial.app/api/sync-comae', {
    method: 'post',
    contentType: 'application/json',
    muteHttpExceptions: true,
    payload: JSON.stringify({ token: props.getProperty('COMAE_TOKEN'), linhas: linhas })
  });

  var codigo = resp.getResponseCode();
  Logger.log('[CREDITO_COMAE] HTTP ' + codigo + ': ' + resp.getContentText().slice(0, 300));
  if (codigo === 200) props.setProperty('CREDITO_COMAE_HASH', hash);
}
