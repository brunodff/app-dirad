const PTAX_SGS_ABA = 'BD_PTAX_BCB';
const PTAX_SGS_FUSO = 'America/Sao_Paulo';

function PTAX_SGS_atualizar() {
  const planilha = SpreadsheetApp.getActiveSpreadsheet();
  let aba = planilha.getSheetByName(PTAX_SGS_ABA);

  if (!aba) {
    aba = planilha.insertSheet(PTAX_SGS_ABA);
  }

  aba.getRange(1, 1, 1, 5).setValues([[
    'DATA',
    'PTAX COMPRA',
    'PTAX VENDA',
    'ATUALIZADO EM',
    'FONTE'
  ]]);

  const hoje = new Date();
  const inicio = new Date(hoje.getFullYear(), 0, 1);

  const dataInicial = Utilities.formatDate(
    inicio,
    PTAX_SGS_FUSO,
    'dd/MM/yyyy'
  );

  const dataFinal = Utilities.formatDate(
    hoje,
    PTAX_SGS_FUSO,
    'dd/MM/yyyy'
  );

  const url =
    'https://api.bcb.gov.br/dados/serie/bcdata.sgs.1/dados' +
    '?formato=json' +
    '&dataInicial=' + encodeURIComponent(dataInicial) +
    '&dataFinal=' + encodeURIComponent(dataFinal);

  const resposta = UrlFetchApp.fetch(url, {
    muteHttpExceptions: true
  });

  if (resposta.getResponseCode() !== 200) {
    throw new Error(
      'Erro ao consultar o Banco Central: ' +
      resposta.getResponseCode() +
      ' — ' +
      resposta.getContentText()
    );
  }

  const dados = JSON.parse(resposta.getContentText());

  if (!Array.isArray(dados) || dados.length === 0) {
    throw new Error(
      'O Banco Central não devolveu cotações para o período consultado.'
    );
  }

  const datasExistentes = new Set();

  if (aba.getLastRow() >= 2) {
    const datasRegistradas = aba
      .getRange(2, 1, aba.getLastRow() - 1, 1)
      .getValues();

    datasRegistradas.forEach(function(linha) {
      if (linha[0] instanceof Date) {
        datasExistentes.add(
          Utilities.formatDate(
            linha[0],
            PTAX_SGS_FUSO,
            'dd/MM/yyyy'
          )
        );
      }
    });
  }

  const agora = new Date();

  const novasLinhas = dados
    .filter(function(item) {
      return !datasExistentes.has(item.data);
    })
    .map(function(item) {
      const partes = item.data.split('/');
      const data = new Date(
        Number(partes[2]),
        Number(partes[1]) - 1,
        Number(partes[0])
      );

      return [
        data,
        '',
        Number(item.valor),
        agora,
        'Banco Central do Brasil — SGS série 1'
      ];
    });

  if (novasLinhas.length > 0) {
    aba
      .getRange(
        aba.getLastRow() + 1,
        1,
        novasLinhas.length,
        5
      )
      .setValues(novasLinhas);
  }

  if (aba.getLastRow() > 2) {
    aba
      .getRange(2, 1, aba.getLastRow() - 1, 5)
      .sort({
        column: 1,
        ascending: true
      });
  }

  aba.setFrozenRows(1);
  aba.getRange('A:A').setNumberFormat('dd/mm/yyyy');
  aba.getRange('B:C').setNumberFormat('0.0000');
  aba.getRange('D:D').setNumberFormat('dd/mm/yyyy hh:mm');

  aba
    .getRange(1, 1, 1, 5)
    .setFontWeight('bold')
    .setBackground('#1F4E78')
    .setFontColor('#FFFFFF');

  aba.autoResizeColumns(1, 5);

  planilha.toast(
    novasLinhas.length + ' cotações incluídas.',
    'PTAX',
    5
  );
}