/**
 * PAINEL COMAE — CRÉDITO E DESCENTRALIZAÇÃO POR OPERAÇÃO
 * E-mails diários do Tesouro Gerencial:
 *   • "CREDITO_COMAE"  → "Recebido" e "Descentralizado"
 *   • "EMPENHOS_COMAE" → "Descentralizado por Unidade"
 * Abas-base p/ Power BI (ocultas, sem formatação): "BD_CREDITO" e "BD_EMPENHOS".
 *
 * LAYOUT FIXO do CREDITO_COMAE (índice 0 = A):
 *   A=PI · B=Operação · C/D=UG Executora · E=Data · F=NC(Documento Origem) ·
 *   G=Descrição · H/I=UG Responsável · J/K=Natureza Despesa ·
 *   L/M=Favorecido · N/O=Doc.Origem-UG · P=Movim. Líquido (+/−).
 *
 * RECEBIDO = positivos cuja descrição TEM "/EMAER-5SC2" E NÃO TEM "/COMAE".
 *   Separado em 2 abas: "Recebido COMAE-EMAER" (UG Resp 120115) e
 *   "Recebido UNIDADES-EMAER" (demais UGs). Ambas agrupadas por operação.
 * ABA "Descentralizado": por OPERAÇÃO, negativos com UG Resp 120115 e /COMAE/.
 *   Exibidos em módulo.
 *
 * LAYOUT FIXO dos EMPENHOS: A=ND · C/D=UG Exec · F=Operação · H/I=UG Resp ·
 *   L=Descrição · N=Disponível · O=A Liquidar · P=Em Liquidação · Q=Liq. a Pagar · R=Pago.
 * REQUER serviços avançados: Drive API e Google Sheets API.
 */

// ── ABAS ────────────────────────────────────────────────────────────────
const ABA_ORIGEM     = 'CREDITO_COMAE';
const ABA_REC_COMAE  = 'Recebido COMAE-EMAER';
const ABA_REC_UNID   = 'Recebido UNIDADES-EMAER';
const ABA_DESCENTR   = 'Descentralizado';
const ABA_EXEC_UNID  = 'Exec. Orç - Unidades';
const ABA_EXEC_COMAE = 'Exec Orç. - COMAE';
const ABA_DADOS_EMP  = 'DADOS_EMPENHOS';
const ABA_BD_CRED    = 'BD_CREDITO';
const ABA_BD_EMP     = 'BD_EMPENHOS';
const ABAS_OCULTAR   = [ABA_ORIGEM, 'Página1', ABA_DADOS_EMP, ABA_BD_CRED, ABA_BD_EMP];
const ABAS_REMOVER   = ['Movimentações de Crédito', 'Movimentações de Crédito CATRIMANI/ZIDA - A10',
                        'DADOS_DESCENTRALIZADO', 'DADOS_DISPONIVEL',
                        'Crédito Disponível - Unidades', 'Empenhos por Unidade',
                        'Descentralizado por Unidade', 'Recebido', 'Remanejamento COMAE', 'Recebido UNIDADES-COMAE'];

const ASSUNTO_CREDITO  = 'CREDITO_COMAE';
const ASSUNTO_EMPENHOS = 'EMPENHOS_COMAE';

// ── COLUNAS FIXAS DO CRÉDITO (índice 0 = A) ─────────────────────────────
// ATENÇÃO: em 01/09/2026 o relatório do Tesouro ganhou DUAS colunas novas no início
// (Ação Orçamentária: código e nome). Tudo deslocou 2 posições à direita.
// Se o layout mudar de novo, ajuste SÓ estes números — nada mais depende da posição.
const CRE_ACAO    = 0;   // A  — Ação Orçamentária (código)   [NOVO]
const CRE_ACAON   = 1;   // B  — Ação Orçamentária (nome)     [NOVO]
const CRE_PI      = 2;   // C  — PI
const CRE_OP      = 3;   // D  — Operação (nome)  [agrupar]
const CRE_UGEXEC  = 4;   // E  — UG Executora (código)
const CRE_UGEXECN = 5;   // F  — UG Executora (nome)
const CRE_DATA    = 6;   // G  — Emissão / Data
const CRE_NC      = 7;   // H  — Documento Origem (NC)
const CRE_DESC    = 8;   // I  — Doc – Observação (descrição)
const CRE_UGRESP  = 9;   // J  — UG Responsável (código)
const CRE_UGRESPN = 10;  // K  — UG Responsável (nome)
const CRE_ND      = 11;  // L  — Natureza Despesa (código)
const CRE_NDN     = 12;  // M  — Natureza Despesa (nome)
const CRE_DIREF   = 13;  // N  — Favorecido (código)
const CRE_DIREFN  = 14;  // O  — Favorecido (nome)
const CRE_ORIG    = 15;  // P  — Doc. Origem–UG (código)
const CRE_ORIGN   = 16;  // Q  — Doc. Origem–UG (nome)
const CRE_VALOR   = 17;  // R  — Movim. Líquido (valor +/−)

const UG_COMAE = '120115';

// Só entram na base linhas que sejam NOTA DE CRÉDITO (coluna F no formato AAAANCxxxxxx).
// O relatório do Tesouro tinha esse filtro; quando ele vem sem, a base traz empenhos,
// contratos e solicitações que não são movimento de crédito.
// Se um dia o relatório voltar a vir filtrado na origem, pode deixar true assim mesmo:
// o filtro é idempotente (só descarta o que já não deveria estar lá).
const EXIGIR_NC_VALIDA = true;

// ── COLUNAS FIXAS DOS EMPENHOS (índice 0 = A) ───────────────────────────
// Também deslocado +2 pelas colunas novas de Ação Orçamentária (A e B).
const EMP_COL_ACAO    = 0, EMP_COL_ACAON = 1;   // A e B — Ação (código e nome) [NOVO]
const EMP_COL_ND      = 2, EMP_COL_NDDSC = 3, EMP_COL_UGEXEC = 4, EMP_COL_UGEXECN = 5;
const EMP_COL_OP      = 7, EMP_COL_UGRESP = 8, EMP_COL_UGRESPN = 9, EMP_COL_DESC = 13;
const EMP_COL_DISP    = 15, EMP_COL_ALIQ = 16, EMP_COL_EMLIQ = 17, EMP_COL_LIQP = 18, EMP_COL_PAGO = 19;
const EMP_COL_PI      = 6;  // G — PI (código). A coluna H (EMP_COL_OP) é o NOME do PI.

const RE_COMAE = /\d+\s*\/\s*COMAE\s*\/\s*\d{4}/i;
const RE_EMAER = /\d+\s*\/\s*EMAER-?5SC2\s*\/\s*\d{4}/i;
const RE_EMAER_SOLIC = /SOLICITACAO DO EMAER/;   // testado sobre texto normalizado (sem acento)
const RE_COMGAP = /COMGAP/;                       // idem
const RE_OP_ACOLHIDA = /OPERACAO ACOLHIDA/;       // idem
const RE_OP_COOPERACION = /COOPERACION/;          // EXERCICIO MULTINACIONAL COOPERACION
// UG Executora da Diretoria de Econ. e Fin. — o crédito chega nela como uma NC e é
// transformado em OUTRA NC (mesmo valor) que chega na UG Executora correta. Só esta
// última deve entrar na planilha; a da Diretoria é duplicidade e fica de fora.
// Há mais de um código (120002 e 121002), por isso também testamos pelo NOME.
const UGS_DIRETORIA_ECONFIN = { '120002': true, '121002': true };
const RE_UG_DIRETORIA_ECONFIN = /DIRETORIA DE ECON/;

function ehUgExecDiretoria_(r) {
  const cod = String(r.ugExecCod || '').replace(/\D/g, '');
  if (UGS_DIRETORIA_ECONFIN[cod]) return true;
  return RE_UG_DIRETORIA_ECONFIN.test(normalizar_(r.ugExecNome));
}

// ── EXCEÇÕES DO RECEBIDO PELO COMAE (alinhado ao Power BI validado) ─────────
// Cada exceção tem critério PRÓPRIO — não é uma regra só para todas:
//  • GOTA e TOTEQ → TODO positivo que chega ao COMAE (2025 e 2026). Regra ampla,
//                   porque o crédito do TED chega como pedido COMAE.
//  • COOPERACION → positiva no COMAE cuja NC tem contrapartida negativa com
//                  origem "DIRETORIA DE ECON" e ND 339000 (par validado).
//  • COMAEX/HEMATITA → NCs pontuais que chegam ao COMAE com "ATENDER".
// CATRIMANI e todas as demais NÃO aceitam pedido COMAE (só descrição EMAER).
const RE_OP_GOTA = /\bGOTA\b/;
const RE_OP_COMAEX = /COMAEX/;
const RE_OP_HEMATITA = /HEMATITA/;
// TOTEQ = "TED - TRANSP. ORGAOS E EQUIPES" (PI D0000102000). Testamos as duas
// grafias possíveis + a sigla, sobre o nome normalizado.
const RE_OP_TOTEQ = /TRANSP\. ORGAOS E EQUIPES|TRANSPORTE DE ORGAOS E EQUIPES|TOTEQ/;
// Correção de UGR: anulação/reemissão administrativa (não é movimentação de crédito).
// CORREÇÃO DE UGR: a NC foi emitida na UG errada e realocada. É ajuste administrativo,
// não movimentação de crédito nem devolução.
// Duas redações aparecem na base:
//   • "CORRECAO DE UGR"            (ex.: NC 2026NC007690 na CATRIMANI, R$ 570.000)
//   • "ANULACAO PARA DESCENTRALIZACAO"  (ex.: NC 2026NC008270 na GARANTIA DE VOTAÇÃO,
//     que tirou o crédito da UG 120107 e passou ao COMAE)
// Sem tratar a segunda, ela era classificada como DEVOLUÇÃO e entrava NEGATIVA no
// Descentralizado — a operação ficava com "descentralizado negativo e recebido zero".
const RE_CORRECAO_UGR = /CORRECAO DE UGR|ANULACAO PARA DESCENTRALIZACAO/;

// Operações que usam a REGRA AMPLA (todo positivo que chega ao COMAE).
function ehOpRegraAmpla_(opN) {
  return RE_OP_GOTA.test(opN) || RE_OP_TOTEQ.test(opN);
}

// NCs pontuais (comparadas por dígitos: funciona vindo como NC ou NE)
const EXCECOES_RECEBIDO_NC = [
  { op: RE_OP_COMAEX,   digitos: '2026006858' },   // EXERCICIO COMAEX
  { op: RE_OP_HEMATITA, digitos: '2026001974' }    // OPERACAO HEMATITA
];

// A operação é uma das de exceção? (usado para NÃO aplicar o recolhimento por
// pareamento nelas — senão anulações de QDD/correção de ND viram "recolhimento")
function ehOperacaoExcecao_(opN) {
  return RE_OP_COOPERACION.test(opN) || ehOpRegraAmpla_(opN) ||
         RE_OP_COMAEX.test(opN) || RE_OP_HEMATITA.test(opN);
}

// Teste SÓ da descrição (sem olhar o sinal): tem EMAER-5SC2 ou "SOLICITAÇÃO DO EMAER";
// na OPERACAO ACOLHIDA também vale COMGAP. Sempre exclui pedidos /COMAE/.
function ehDescricaoRecebida_(r) {
  if (RE_COMAE.test(r.descricao)) return false;
  if (RE_EMAER.test(r.descricao)) return true;
  const descN = normalizar_(r.descricao);   // sem acento, maiúsculas
  if (RE_EMAER_SOLIC.test(descN)) return true;
  if (RE_OP_ACOLHIDA.test(normalizar_(r.operacao)) && RE_COMGAP.test(descN)) return true;
  return false;
}

// GOTA e TOTEQ: aceitam pedido COMAE como recebido. Vale o POSITIVO que CHEGOU ao
// COMAE (UG Exec ≠ DIREF). A saída do COMAE para as unidades NÃO entra aqui — ela é
// DESCENTRALIZADO (regra do par). Só entra como negativo o recolhimento, isto é, a
// saída do COMAE que NÃO teve contrapartida positiva em unidade nenhuma.
function ehRecebidoRegraAmpla_(r) {
  return r.ugRespCod === UG_COMAE && ehOpRegraAmpla_(normalizar_(r.operacao));
}

// COOPERACION: positiva no COMAE cuja NC casa com a contrapartida DIRETORIA/339000.
// O conjunto ncCoopEmaer é montado em construirSetsCoop_().
function ehRecebidoCooperacion_(r, ncCoopEmaer) {
  return r.sinal > 0 && r.ugRespCod === UG_COMAE &&
         RE_OP_COOPERACION.test(normalizar_(r.operacao)) && !!ncCoopEmaer[chaveNC_(r)];
}

// COMAEX / HEMATITA: NC pontual que chega ao COMAE com "ATENDER" na descrição.
function ehRecebidoPontual_(r) {
  if (r.sinal <= 0 || r.ugRespCod !== UG_COMAE) return false;
  if (normalizar_(r.descricao).indexOf('ATENDER') === -1) return false;
  const opN = normalizar_(r.operacao);
  const dig = String(r.nc || '').replace(/\D/g, '');
  return EXCECOES_RECEBIDO_NC.some(function (e) {
    return e.op.test(opN) && dig === e.digitos;
  });
}

// Monta o conjunto de NCs da COOPERACION que têm contrapartida negativa com
// origem "DIRETORIA DE ECON" e ND 339000.
function construirSetsCoop_(registros) {
  const ncCoopEmaer = {};
  registros.forEach(function (r) {
    if (!RE_OP_COOPERACION.test(normalizar_(r.operacao))) return;
    if (r.sinal < 0 && r.ndCod === '339000' &&
        /DIRETORIA DE ECON/.test(normalizar_(r.origemNome))) {
      if (chaveNC_(r)) ncCoopEmaer[chaveNC_(r)] = true;
    }
  });
  return ncCoopEmaer;
}

// Exceções que validam o par por conta própria podem entrar mesmo se a UG Executora
// for a Diretoria (o par já garante que é crédito de verdade).
function ehBypassDiretoria_(r, ncCoopEmaer) {
  return ehRecebidoCooperacion_(r, ncCoopEmaer) || ehRecebidoPontual_(r);
}

// Uma linha POSITIVA é "recebida" por qualquer um destes caminhos.
function ehRecebidoPositivo_(r, ncCoopEmaer) {
  if (r.sinal <= 0) return false;
  if (ehRecebidoCooperacion_(r, ncCoopEmaer)) return true;   // par COOPERACION
  if (ehRecebidoPontual_(r)) return true;                    // COMAEX / HEMATITA
  if (ehUgExecDiretoria_(r)) return false;                   // duplicidade da Diretoria
  if (ehRecebidoRegraAmpla_(r)) return true;                 // GOTA / TOTEQ no COMAE
  const opN = normalizar_(r.operacao);
  // nas demais operações de exceção, só o critério próprio vale (nada de descrição)
  if (RE_OP_COOPERACION.test(opN) || RE_OP_COMAEX.test(opN) || RE_OP_HEMATITA.test(opN)) {
    return false;
  }
  return ehDescricaoRecebida_(r);                            // CATRIMANI e demais
}

// Decide QUALQUER linha (positiva ou negativa) para as abas de Recebido.
// SOMENTE 2026 (regra geral do painel).
//  • chaveRecebidaPositiva = { 'ugResp|nc': true } das positivas já recebidas.
//  • ncEntraUnidade        = { 'nc@operacao': true } das NCs com positiva em unidade.
//    Se a NC entrou em unidade, a negativa do COMAE é DESCENTRALIZAÇÃO (aparece na aba
//    Descentralizado, pela linha da unidade) e NÃO recolhimento.
function ehRecebidoLinha_(r, ncCoopEmaer, chaveRecebidaPositiva, ncEntraUnidade) {
  if (r.sinal === 0) return false;
  if (extrairAno_(r.data) !== ANO_EXERCICIO) return false;   // painel só exibe o exercício
  if (r.sinal > 0) return ehRecebidoPositivo_(r, ncCoopEmaer);

  // ---- NEGATIVO = RECOLHIMENTO ----
  if (ncEntraUnidade[chaveNC_(r)]) return false;      // virou descentralização, não recolhimento
  if (ehUgExecDiretoria_(r)) return false;            // nunca a linha da Diretoria
  if (ehRecebidoRegraAmpla_(r)) return true;          // GOTA / TOTEQ: saída sem destino = recolhimento
  if (ehDescricaoRecebida_(r)) return true;           // descrição EMAER (CATRIMANI)
  if (ehOperacaoExcecao_(normalizar_(r.operacao))) return false;
  return !!chaveRecebidaPositiva[r.ugRespCod + '|' + r.nc];
}

// Mantido por compatibilidade (regra padrão por descrição, para positivos).
function ehRecebido_(r) {
  return r.sinal > 0 && ehDescricaoRecebida_(r);
}





// ── OPERAÇÕES SEM PI PRÓPRIO (desdobradas pela descrição) ──────────────────
// Algumas operações não têm PI exclusivo e ficam diluídas em PIs genéricos (ex.:
// DESTAQUES). A única forma de identificá-las é pela descrição da nota.
// SEMANA DA PATRIA: aparece (a) dentro de DESTAQUES, reconhecível só pela descrição,
// e (b) na operação "APOIO ADMINISTRATIVO A SEMANA DA PATRIA". As duas fontes são
// unificadas numa operação própria.
// Para acrescentar outra operação assim, basta incluir um item nesta lista.
const OPERACOES_POR_DESCRICAO = [
  { nome: 'SEMANA DA PATRIA', re: /SEMANA DA PATRIA/ }
];

// Devolve a operação EFETIVA: se a descrição (ou o próprio nome da operação) casar com
// alguma regra acima, retorna o nome desdobrado; senão devolve a operação original.
// PI DESTAQUES (D0000010000) na ação 2000 = crédito da Semana da Pátria (a mesma regra do app).
// Vale também para a EXECUÇÃO: a descrição do empenho quase nunca cita a operação, e sem esta
// regra o empenho ficaria em "DESTAQUES" enquanto o crédito fica em "SEMANA DA PATRIA".
const PI_DESTAQUES = 'D0000010000';
// O PI DESTAQUES é genérico: guarda o crédito de vários eventos e de várias unidades da FAB.
// Nas ações de operação (20X7, 219C, 4269) ele continua sendo a operação "DESTAQUES". Nas demais
// ações, cada nota recebe o evento pela descrição (ou pela nota que ela cita) e só fica a nota do
// COMAE (ver classificarDestaques_). A execução dessas ações é dividida entre os eventos na
// proporção do crédito de 2026 da mesma UGR, ND e ação (ver lerEmpenhos_).
const ACOES_OPERACAO_DESTAQUES = ['20X7', '219C', '4269'];
const EVENTOS_DESTAQUES = [
  { nome: 'SEMANA DA PATRIA', re: /SEMANA DA PATRIA/ },
  { nome: 'CALHA NORTE',      re: /CALH[AO] NORTE/ },          // "CALHO NORTE" aparece em notas reais
  { nome: 'APOIO MS NA TIY',  re: /\bTIY\b|MINISTERIO DA SAUDE/ },
  { nome: 'OPERACAO ATLAS',   re: /\bOP(ERACAO|\.)? ATLAS\b/ }
];
function ehDestaqueEvento_(piCod, acaoCod) {
  return String(piCod || '').trim() === PI_DESTAQUES &&
         ACOES_OPERACAO_DESTAQUES.indexOf(String(acaoCod || '').trim()) === -1;
}
function eventoDaDescricao_(descricao) {
  const dsN = normalizar_(descricao);
  for (let i = 0; i < EVENTOS_DESTAQUES.length; i++) {
    if (EVENTOS_DESTAQUES[i].re.test(dsN)) return EVENTOS_DESTAQUES[i].nome;
  }
  return '';
}
function ncsCitadas_(descricao) {
  return (String(descricao || '').toUpperCase().match(/\d{4}NC\d{6}/g) || []);
}

// Notas do PI DESTAQUES fora das ações de operação: dá o evento a cada uma e tira as que não são do
// COMAE. Ordem: (1) evento pela descrição; (2) a nota citada por uma nota com evento herda o evento, e
// a nota que cita uma nota com evento também ("ANUL P/ ... CALHA NORTE 2026NC001454/2026NC007306");
// (3) a nota sem evento (ex.: anulação de saldo residual) vai para o evento com mais crédito na mesma
// UGR, ND, ação e ano. Fica a nota com evento, com UGR do COMAE ou com pedido /COMAE/; a sem evento
// vira "DESTAQUES".
function classificarDestaques_(registros) {
  const evento = {};
  const alvo = registros.filter(function (r) { return ehDestaqueEvento_(r.piCod, r.acaoCod); });
  alvo.forEach(function (r) {
    if (!ncValida_(r.nc) || evento[r.nc]) return;
    const ev = eventoDaDescricao_(r.descricao);
    if (ev) evento[r.nc] = ev;
  });
  for (let volta = 0, mudou = true; mudou && volta < 6; volta++) {
    mudou = false;
    alvo.forEach(function (r) {
      const refs = ncsCitadas_(r.descricao);
      if (evento[r.nc]) {
        refs.forEach(function (ref) { if (!evento[ref]) { evento[ref] = evento[r.nc]; mudou = true; } });
      } else if (ncValida_(r.nc)) {
        for (let i = 0; i < refs.length; i++) {
          if (evento[refs[i]]) { evento[r.nc] = evento[refs[i]]; mudou = true; break; }
        }
      }
    });
  }
  const chave = function (r) { return r.ugRespCod + '|' + r.ndCod + '|' + r.acaoCod + '|' + extrairAno_(r.data); };
  const porChave = {};
  alvo.forEach(function (r) {
    const ev = evento[r.nc];
    if (!ev) return;
    const k = chave(r);
    porChave[k] = porChave[k] || {};
    porChave[k][ev] = (porChave[k][ev] || 0) + r.sinal;
  });
  const out = [];
  registros.forEach(function (r) {
    if (!ehDestaqueEvento_(r.piCod, r.acaoCod)) { out.push(r); return; }
    let ev = evento[r.nc] || '';
    if (!ev && porChave[chave(r)]) {
      let maior = -1;
      Object.keys(porChave[chave(r)]).forEach(function (e) {
        const v = Math.abs(porChave[chave(r)][e]);
        if (v > maior) { maior = v; ev = e; }
      });
    }
    if (!ev && r.ugRespCod !== UG_COMAE && !RE_COMAE.test(r.descricao)) return;   // não é do COMAE
    r.operacao = ev || 'DESTAQUES';
    out.push(r);
  });
  return out;
}

// Crédito de 2026 do PI DESTAQUES fora das ações de operação, por UGR|ND|ação e evento.
function creditoDestaquesPorEvento_(registros) {
  const m = {};
  registros.forEach(function (r) {
    if (!ehDestaqueEvento_(r.piCod, r.acaoCod) || extrairAno_(r.data) !== ANO_EXERCICIO) return;
    const k = r.ugRespCod + '|' + r.ndCod + '|' + r.acaoCod;
    m[k] = m[k] || {};
    m[k][r.operacao] = (m[k][r.operacao] || 0) + r.sinal;
  });
  return m;
}

// A ação 20YJ (vigilância em saúde, do Ministério da Saúde) só chega à FAB pelo TED 56/2024 da Operação
// Gota. O crédito remanejado para compra com câmbio sai do PI da Gota para o PI 00000CAMBIO na mesma ação
// (ex.: NC 2026NC007855, R$ 2.849.133,51 na DIRAD) e continua sendo da Gota.
const ACAO_GOTA = '20YJ';
function operacaoEfetiva_(operacao, descricao, piCod, acaoCod) {
  if (String(acaoCod || '').trim() === ACAO_GOTA) return 'OPERACAO GOTA';
  const opN = normalizar_(operacao);
  const dsN = normalizar_(descricao);
  for (let i = 0; i < OPERACOES_POR_DESCRICAO.length; i++) {
    const r = OPERACOES_POR_DESCRICAO[i];
    if (r.re.test(opN) || r.re.test(dsN)) return r.nome;
  }
  return operacao;
}

// NC válida = formato AAAANCxxxxxx. "SEM NC", vazio, "-9" ou qualquer outro texto NÃO
// serve para parear movimentos (senão linhas distintas viram falsa contrapartida).
function ncValida_(nc) {
  return /^\d{4}NC\d+$/i.test(String(nc || ''));
}

// Chave de pareamento entre movimentos: NC + OPERAÇÃO.
// ATENÇÃO: a mesma NC pode aparecer em operações DIFERENTES (ex.: 2026NC006924 existe
// na COMAEX e na COOPERACION). Parear só pelo número da NC fazia uma troca de QDD
// interna do COMAE ser confundida com descentralização, inflando o Descentralizado e o
// Recebido no mesmo valor (o erro se compensava e a equação continuava fechando).
function chaveNC_(r) {
  if (!ncValida_(r.nc)) return '';   // NC inválida nunca pareia
  return String(r.nc) + '@' + normalizar_(r.operacao || '');
}

// Rótulo de exibição das operações. O nome interno (chave) NÃO muda — só o que aparece
// nos banners das abas. Para renomear uma operação na tela, basta acrescentar aqui.
const ROTULOS_OPERACAO = {
  'OP CATRIMANI II': 'OP CATRIMANI II/ZIDA',
  'APOIO LOGISTICO - AERONAUTICA': 'GVA - Aeronáutica',
  'GARANTIA DE VOTACAO E APURACAO - AERONAUTICA': 'GVA - Terrestre'
};
function rotuloOperacao_(nome) {
  const n = String(nome == null ? '' : nome).trim();
  if (ROTULOS_OPERACAO[n]) return ROTULOS_OPERACAO[n];
  // tolera variações de acento/caixa
  const alvo = normalizar_(n);
  for (const k in ROTULOS_OPERACAO) {
    if (normalizar_(k) === alvo) return ROTULOS_OPERACAO[k];
  }
  return n;
}

// SUB-OP: só em operações CATRIMANI. "ZIDA" na descrição → ZIDA; senão → CATRIMANI.
const RE_ZIDA = /\bZIDA\b/i;
const RE_OP_CATRIMANI = /CATRIMANI/i;
const RE_DESC_CATRIMANI = /CATRIMANI/i;   // "CATRIMANI" na descrição

// SUB-OP (só operações CATRIMANI): descrição com ZIDA (ou ZIDA/CATRIMANI) → ZIDA;
// com CATRIMANI → CATRIMANI; sem nenhum → '' (sem informação).
function subOpDe_(operacao, descricao) {
  if (!RE_OP_CATRIMANI.test(normalizar_(operacao))) return '';
  if (RE_ZIDA.test(descricao)) return 'ZIDA';
  if (RE_DESC_CATRIMANI.test(descricao)) return 'CATRIMANI';
  return '';
}

// Blocos da aba Recebido
const REC_COMAE  = 'COMAE';
const REC_OUTRAS = 'OUTRAS';
const ROTULO_REC = { COMAE: 'RECEBIDO PELO COMAE (120115)', OUTRAS: 'RECEBIDO POR OUTRAS UNIDADES' };

const CELULA_BOTAO  = 'J2';
const CELULA_STATUS = 'J3';

const COR_AZUL_ESCURO = '#0D2C4F';
const COR_AZUL_MEDIO  = '#1B4A7A';
const COR_AZUL_CLARO  = '#DCE6F1';
const COR_AZUL_SUAVE  = '#EEF3F9';
const COR_VERDE       = '#1E7145';
const COR_VERDE_CLARO = '#E6F2EB';
const COR_VERDE_REAL  = '#D6EADD';
const COR_VERMELHO    = '#9C2B2B';
const COR_VERM_CLARO  = '#F7E9E9';
const COR_AMBAR       = '#8A6D1D';
const COR_AMBAR_CLARO = '#FBF3DC';
const COR_BORDA       = '#B8C4D0';
const COR_SUBB_COMAE  = '#1E7145';
const COR_SUBB_OUTRAS = '#33608F';
const COR_FAIXA_ANO   = '#C9D6E5';
const TOM_A = '#FFFFFF';
const TOM_B = '#F4F7FB';

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('📊 COMAE')
    .addItem('🔄 Sincronizar tudo', 'sincronizarTudo')
    .addItem('🔎 Recriar filtros por operação', 'recriarFiltros')
    .addItem('🔍 Diagnosticar base', 'diagnosticarBase')
    .addToUi();
}

function verificarSheetsApi_() {
  if (typeof Sheets === 'undefined') {
    throw new Error('Habilite a "Google Sheets API" em Serviços (+) no editor do Apps Script.');
  }
}

// ═══ BOTÃO ══════════════════════════════════════════════════════════════
function aoEditarPlanilha(e) {
  const rng = e.range;
  if (rng.getSheet().getName() !== ABA_REC_COMAE) return;
  if (rng.getA1Notation() !== CELULA_BOTAO) return;
  if (rng.getValue() !== true) return;
  SpreadsheetApp.getActive().toast('Sincronizando e-mails…', 'COMAE', 25);
  sincronizarTudo();
}

function instalarGatilhoBotao_() {
  const existe = ScriptApp.getProjectTriggers().some(function (t) {
    return t.getHandlerFunction() === 'aoEditarPlanilha';
  });
  if (!existe) {
    ScriptApp.newTrigger('aoEditarPlanilha')
      .forSpreadsheet(SpreadsheetApp.getActive()).onEdit().create();
  }
}

function registrarStatus_(texto, erro) {
  const aba = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ABA_REC_COMAE);
  if (!aba) return;
  aba.getRange(CELULA_STATUS).setValue(texto).setFontSize(8)
    .setFontColor(erro ? COR_VERMELHO : COR_VERDE)
    .setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
}

// ═══ PERSISTÊNCIA DAS ESCOLHAS MANUAIS DE SUB-OP ════════════════════════
// Lê a coluna SUB-OP da aba (antes de recriá-la) e devolve mapa { NC: 'CATRIMANI'|'ZIDA' }.
// Chave = número da NC (estável entre sincronizações).
function lerOverridesSubOp_(nomeAba) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const aba = ss.getSheetByName(nomeAba);
  const overrides = {};
  if (!aba) return overrides;
  const lastRow = aba.getLastRow(), lastCol = aba.getLastColumn();
  if (lastRow < 8) return overrides;
  const vals = aba.getRange(1, 1, lastRow, lastCol).getValues();

  // localiza a coluna SUB-OP e a coluna NOTA DE CRÉDITO pelo cabeçalho
  let cSub = -1, cNc = -1;
  for (let r = 0; r < vals.length && cSub < 0; r++) {
    for (let c = 0; c < vals[r].length; c++) {
      const h = normalizar_(vals[r][c]);
      if (h === 'SUB-OP') cSub = c;
      if (cNc < 0 && (h.indexOf('NOTA DE CREDITO') !== -1 || h === 'NC')) cNc = c;
    }
  }
  if (cSub < 0 || cNc < 0) return overrides;

  for (let r = 0; r < vals.length; r++) {
    const sub = String(vals[r][cSub] || '').trim().toUpperCase();
    if (sub !== 'CATRIMANI' && sub !== 'ZIDA') continue;
    const m = String(vals[r][cNc] || '').match(/(\d{4}NC\d+)/i);
    if (m) overrides[m[1]] = sub;
  }
  return overrides;
}

function aplicarOverridesSubOp_(registros, overrides) {
  if (!overrides) return;
  registros.forEach(function (r) {
    // reaplica a escolha manual mesmo se a automática ficou em branco,
    // desde que seja uma operação CATRIMANI (onde o SUB-OP faz sentido).
    if (overrides[r.nc] && RE_OP_CATRIMANI.test(normalizar_(r.operacao))) r.subop = overrides[r.nc];
  });
}

// ═══ SINCRONIZAÇÃO ══════════════════════════════════════════════════════
// Duas sincronizações ao mesmo tempo (botão + gatilho de 5 min do app.gs) dividem a cota e uma delas
// estoura os 6 minutos do Apps Script. A marca SINC_EM_ANDAMENTO barra a segunda; vale por 7 minutos,
// para não travar se uma execução for interrompida pelo limite de tempo (o finally não roda nesse caso).
const SINC_EM_ANDAMENTO = 'SINC_EM_ANDAMENTO';
function sincronizarTudo() {
  const props = PropertiesService.getScriptProperties();
  const desde = Number(props.getProperty(SINC_EM_ANDAMENTO) || 0);
  if (Date.now() - desde < 7 * 60000) {
    const msg = 'Já há uma sincronização em andamento (desde ' +
      Utilities.formatDate(new Date(desde), 'America/Manaus', 'HH:mm') + '). Aguarde ela terminar.';
    registrarStatus_('⏳ ' + msg, false);
    throw new Error(msg);
  }
  props.setProperty(SINC_EM_ANDAMENTO, String(Date.now()));
  try {
    sincronizarTudoSemTrava_();
  } finally {
    props.deleteProperty(SINC_EM_ANDAMENTO);
  }
}

function sincronizarTudoSemTrava_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  try {
    verificarSheetsApi_();

    // captura as escolhas manuais de SUB-OP ANTES de apagar as abas
    const overridesRec  = lerOverridesSubOp_(ABA_REC_COMAE);
    const overridesDesc = lerOverridesSubOp_(ABA_DESCENTR);

    ABAS_REMOVER.forEach(function (n) {
      const s = ss.getSheetByName(n);
      if (s) ss.deleteSheet(s);
    });

    const iCred = importarEmailParaAba_(ASSUNTO_CREDITO, ABA_ORIGEM);
    const iEmp  = importarEmailParaAba_(ASSUNTO_EMPENHOS, ABA_DADOS_EMP);
    SpreadsheetApp.flush();

    const base = lerBaseNC_(ABA_ORIGEM);
    // Crédito de 2026 do PI DESTAQUES por UGR|ND|ação e evento: divide a execução (ver lerEmpenhos_)
    const creditoDestaques = creditoDestaquesPorEvento_(base.registros);

    // RECEBIDO — regras alinhadas ao Power BI validado:
    //  (1) POSITIVOS (ehRecebidoPositivo_): GOTA = todo positivo no COMAE (2025 e 2026);
    //      COOPERACION = par NC com contrapartida DIRETORIA/ND 339000; COMAEX e HEMATITA
    //      = NCs pontuais com "ATENDER"; CATRIMANI e demais = só descrição EMAER.
    //      A linha cuja UG EXECUTORA é a Diretoria é duplicidade e não entra (exceto nas
    //      exceções que já validam o par).
    //  (2) NEGATIVOS = RECOLHIMENTO (≠ Descentralizado), só a partir de 2026:
    //      (i) descrição com EMAER (caminho da CATRIMANI: anulações abatem); ou
    //      (ii) pareamento NC + mesma UG Responsável — mas NÃO nas operações de exceção,
    //           senão anulações de QDD e correções de ND viram "recolhimento" indevido.
    const ncCoopEmaer = construirSetsCoop_(base.registros);

    // NCs que têm linha POSITIVA em unidade (≠ COMAE): a negativa do COMAE dessas NCs
    // é DESCENTRALIZAÇÃO, não recolhimento.
    const ncEntraUnidade = {};
    base.registros.forEach(function (r) {
      if (r.sinal > 0 && r.ugRespCod !== UG_COMAE && chaveNC_(r)) ncEntraUnidade[chaveNC_(r)] = true;
    });

    const chaveRecebidaPositiva = {};   // chave = UG Responsável + '|' + NC
    base.registros.forEach(function (r) {
      if (ehRecebidoPositivo_(r, ncCoopEmaer)) chaveRecebidaPositiva[r.ugRespCod + '|' + r.nc] = true;
    });

    const recebidos = base.registros.filter(function (r) {
      return ehRecebidoLinha_(r, ncCoopEmaer, chaveRecebidaPositiva, ncEntraUnidade);
    });
    let recComae    = recebidos.filter(function (r) { return r.ugRespCod === UG_COMAE; });
    let recUnid     = recebidos.filter(function (r) { return r.ugRespCod !== UG_COMAE; });
    // Na operação CATRIMANI, a aba UNIDADES-EMAER fica só com pedidos EMAER (/EMAER-5SC2/)
    recUnid = recUnid.filter(function (r) {
      if (RE_OP_CATRIMANI.test(normalizar_(r.operacao)) && !RE_EMAER.test(r.descricao)) return false;
      return true;
    });

    // ═══ DECOMPOSIÇÃO DO COMAE (fecha por Operação, ND e UG Executora) ═══════
    //   [A] RECEBIDO COMAE-EMAER ... TODAS as movimentações do COMAE, EXCETO as saídas
    //       para unidades. Inclui o recebimento do EMAER, os recolhimentos e as TROCAS
    //       DE ND dentro do COMAE (entra na 15, sai da 15, entra na 30 — cada perna
    //       aparece uma vez).
    //   [B] DESCENTRALIZADO ........ notas que SAÍRAM do COMAE, na ND de SAÍDA (antes
    //       da eventual troca de natureza no caminho).
    //   [E] EMPENHADO .............. base de empenhos (abas Exec. Orç.)
    //   DISPONÍVEL = A − B − E
    //
    //   A aba "Recebido UNIDADES-COMAE" mostra o que CHEGOU nas unidades (linha da
    //   unidade, na ND de chegada) — serve para saber quanto cada UG recebeu, mas NÃO
    //   entra na conta do disponível do COMAE por ND.

    // reaplica as escolhas manuais de SUB-OP por cima da classificação automática
    aplicarOverridesSubOp_(recComae, overridesRec);

    const ncSaiComae = {};    // NCs com linha NEGATIVA no COMAE (saiu do COMAE)
    const ncEntraComae = {};  // NCs com linha POSITIVA no COMAE (voltou ao COMAE)
    base.registros.forEach(function (r) {
      if (r.ugRespCod !== UG_COMAE) return;
      if (!chaveNC_(r)) return;
      if (r.sinal < 0) ncSaiComae[chaveNC_(r)] = true;
      if (r.sinal > 0) ncEntraComae[chaveNC_(r)] = true;
    });

    // Unidade de destino por NC (exibida na linha de saída do COMAE)
    const destinoPorNC = {};
    base.registros.forEach(function (r) {
      if (r.sinal > 0 && r.ugRespCod !== UG_COMAE && chaveNC_(r) && !destinoPorNC[chaveNC_(r)]) {
        destinoPorNC[chaveNC_(r)] = r.ugResp;
      }
    });

    // Marca as SAÍDAS do COMAE (linha negativa do COMAE cuja NC chegou em unidade)
    function ehSaidaComae_(r) {
      if (extrairAno_(r.data) !== ANO_EXERCICIO) return false;
      if (r.ugRespCod !== UG_COMAE) return false;
      if (r.sinal >= 0) return false;
      if (!ncValida_(r.nc)) return false;   // sem NC válida não há par possível
      if (!ncEntraUnidade[chaveNC_(r)]) return false;
      if (RE_OP_CATRIMANI.test(normalizar_(r.operacao)) &&
          RE_COMGAP.test(normalizar_(r.descricao))) return false;
      if (RE_CORRECAO_UGR.test(normalizar_(r.descricao))) return false;
      return true;
    }

    // NCs que têm linha NEGATIVA em unidade (a unidade devolveu crédito)
    const ncNegativaEmUnidade = {};
    base.registros.forEach(function (r) {
      if (r.sinal < 0 && r.ugRespCod !== UG_COMAE && chaveNC_(r)) ncNegativaEmUnidade[chaveNC_(r)] = true;
    });

    // DEVOLUÇÃO AO COMAE: linha POSITIVA no COMAE cuja NC tem contrapartida NEGATIVA em
    // unidade. É crédito que já saiu do COMAE (já contou no Recebido quando veio do
    // EMAER) e está voltando. Não pode contar de novo como recebido — entra NEGATIVO no
    // Descentralizado, abatendo o que está com as unidades.
    // Exclui CORREÇÃO DE UGR: ali a NC foi emitida na UGR errada e reemitida — é ajuste
    // administrativo, não devolução.
    function ehDevolucaoComae_(r) {
      if (extrairAno_(r.data) !== ANO_EXERCICIO) return false;
      if (r.ugRespCod !== UG_COMAE) return false;
      if (r.sinal <= 0) return false;
      if (!ncValida_(r.nc)) return false;
      if (!ncNegativaEmUnidade[chaveNC_(r)]) return false;
      if (RE_CORRECAO_UGR.test(normalizar_(r.descricao))) return false;
      return true;
    }

    // [B] DESCENTRALIZADO = saídas do COMAE (positivo) + devoluções (negativo).
    const saidas = base.registros.filter(ehSaidaComae_).map(function (r) {
      const c = {};
      for (const k in r) c[k] = r[k];
      c.sinal = Math.abs(r.sinal);
      c.valor = Math.abs(r.sinal);
      c.ugResp = destinoPorNC[chaveNC_(r)] || r.ugResp;
      return c;
    });
    const devolucoes = base.registros.filter(ehDevolucaoComae_).map(function (r) {
      const c = {};
      for (const k in r) c[k] = r[k];
      c.sinal = -Math.abs(r.sinal);   // abate o descentralizado
      c.valor = Math.abs(r.sinal);
      c.ugResp = destinoPorNC[chaveNC_(r)] || r.ugResp;
      return c;
    });
    const descentr = saidas.concat(devolucoes);
    aplicarOverridesSubOp_(descentr, overridesDesc);

    // [A] Complementa o RECEBIDO com as demais movimentações do COMAE (trocas de ND e
    // ajustes) — tudo que NÃO é saída para unidade e NÃO é devolução.
    const jaNoRec = {};
    recComae.forEach(function (r) { jaNoRec[r.nc + '|' + r.ndCod + '|' + r.sinal] = true; });
    const complementoComae = base.registros.filter(function (r) {
      if (extrairAno_(r.data) !== ANO_EXERCICIO) return false;
      if (r.ugRespCod !== UG_COMAE) return false;
      if (r.sinal === 0) return false;
      if (ehSaidaComae_(r)) return false;                                  // é saída
      if (ehDevolucaoComae_(r)) return false;                              // é devolução
      if (jaNoRec[r.nc + '|' + r.ndCod + '|' + r.sinal]) return false;     // já está lá
      return true;
    });
    recComae = recComae.concat(complementoComae);
    // remove do Recebido qualquer devolução que tenha entrado pela regra do EMAER
    recComae = recComae.filter(function (r) { return !ehDevolucaoComae_(r); });

    // LIMPEZA: remove os pares que SE ANULAM dentro da MESMA NC + MESMA ND
    // (ex.: +570.000 e −570.000 na mesma nota e natureza). São entradas/saídas idênticas
    // que só poluem a aba — o líquido delas é zero, então nem o total nem a distribuição
    // por ND mudam.
    // ATENÇÃO: pares em ND DIFERENTES (sai da 15, entra na 30) NÃO são removidos — são a
    // troca de natureza de verdade, e sem elas o disponível por ND deixa de fechar.
    recComae = limparParesQueAnulam_(recComae);
    aplicarOverridesSubOp_(recComae, overridesRec);



    if (recebidos.length === 0 && descentr.length === 0) {
      throw new Error('Nenhuma NC classificável na base. Verifique o layout (Diagnosticar base).');
    }

    const emp = lerEmpenhos_(creditoDestaques).registros;
    const empComae = emp.filter(function (d) { return d.ugRespCod === UG_COMAE; });
    const empUnid  = emp.filter(function (d) { return d.ugRespCod !== UG_COMAE; });

    const bComae = gerarAbaRecebidoComae_(recComae);
    const bUnid2 = gerarAbaRecebidoUnidades_(recUnid);
    const bDesc  = gerarAbaDescentralizado_(limparParesQueAnulam_(descentr));
    const bEU    = gerarAbaExecOrc_(empUnid,  ABA_EXEC_UNID,
                     'EXECUÇÃO ORÇAMENTÁRIA — UNIDADES (UG Resp ≠ 120115)', false);
    const bEC    = gerarAbaExecOrc_(empComae, ABA_EXEC_COMAE,
                     'EXECUÇÃO ORÇAMENTÁRIA — COMAE (UG Resp 120115)', true);
    gerarBaseCreditoPBI_(base.registros);
    gerarBaseEmpenhosPBI_(emp);
    SpreadsheetApp.flush();

    let n = 0;
    n += aplicarFiltrosPorOperacao_(ss.getSheetByName(ABA_REC_COMAE),  bComae.blocos, bComae.nCols);
    n += aplicarFiltrosPorOperacao_(ss.getSheetByName(ABA_REC_UNID),   bUnid2.blocos, bUnid2.nCols);
    n += aplicarFiltrosPorOperacao_(ss.getSheetByName(ABA_DESCENTR),   bDesc.blocos,  bDesc.nCols);
    if (bEU) n += aplicarFiltrosPorOperacao_(ss.getSheetByName(ABA_EXEC_UNID),  bEU.blocos, bEU.nCols);
    if (bEC) n += aplicarFiltrosPorOperacao_(ss.getSheetByName(ABA_EXEC_COMAE), bEC.blocos, bEC.nCols);

    ABAS_OCULTAR.forEach(function (nome) {
      const s = ss.getSheetByName(nome);
      if (s) s.hideSheet();
    });
    instalarGatilhoBotao_();

    registrarStatus_('✔ ' + Utilities.formatDate(new Date(), 'America/Manaus', 'dd/MM HH:mm') +
      ' | créd ' + iCred.dataEmail + ' | emp ' + iEmp.dataEmail +
      ' | COMAE ' + recComae.length + ' / Unid ' + recUnid.length + ' / Desc ' + descentr.length +
      ' | ' + n + ' filtros', false);
    ss.setActiveSheet(ss.getSheetByName(ABA_REC_COMAE));
    SpreadsheetApp.getActive().toast(
      'Concluído. ' + (recComae.length + recUnid.length) + ' recebidas, ' +
      descentr.length + ' descentralizadas.', 'COMAE', 6);
  } catch (err) {
    registrarStatus_('✖ ERRO: ' + err.message, true);
    SpreadsheetApp.getActive().toast('Erro: ' + err.message, 'COMAE', 25);
    throw err;
  }
}

function recriarFiltros() {
  verificarSheetsApi_();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let total = 0;
  [ABA_REC_COMAE, ABA_REC_UNID, ABA_DESCENTR, ABA_EXEC_UNID, ABA_EXEC_COMAE].forEach(function (nome) {
    const aba = ss.getSheetByName(nome);
    if (!aba) return;
    const b = detectarBlocosNaAba_(aba);
    total += aplicarFiltrosPorOperacao_(aba, b.blocos, b.nCols);
  });
  SpreadsheetApp.getUi().alert('Filtros recriados', total + ' filtros criados.\n\n' +
    'Use: Dados → Mudar visualização → escolha a operação.', SpreadsheetApp.getUi().ButtonSet.OK);
}

function detectarBlocosNaAba_(aba) {
  const nCols = aba.getLastColumn();
  const vals = aba.getRange(1, 1, aba.getLastRow(), 1).getValues();
  const blocos = [];
  for (let r = 0; r < vals.length; r++) {
    const v = String(vals[r][0] || '');
    if (v.indexOf('◆ ') === 0) {
      const linhaHeader = r + 2;
      let fim = linhaHeader;
      for (let k = r + 2; k < vals.length; k++) {
        const s = String(vals[k][0] || '');
        if (s.indexOf('◆ ') === 0) break;
        if (s !== '') fim = k + 1;
      }
      blocos.push({ titulo: v.replace('◆ ', ''), linhaHeader: linhaHeader, linhaFim: fim });
    }
  }
  return { blocos: blocos, nCols: nCols };
}

// ═══ FILTROS ════════════════════════════════════════════════════════════
function aplicarFiltrosPorOperacao_(aba, blocos, nCols) {
  if (!aba || !blocos || !blocos.length) return 0;
  verificarSheetsApi_();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheetId = aba.getSheetId();
  if (aba.getFilter()) aba.getFilter().remove();

  try {
    const meta = Sheets.Spreadsheets.get(ss.getId(),
      { fields: 'sheets(properties/sheetId,filterViews/filterViewId)' });
    const del = [];
    (meta.sheets || []).forEach(function (sh) {
      if (sh.properties.sheetId !== sheetId) return;
      (sh.filterViews || []).forEach(function (fv) {
        del.push({ deleteFilterView: { filterId: fv.filterViewId } });
      });
    });
    if (del.length) Sheets.Spreadsheets.batchUpdate({ requests: del }, ss.getId());
  } catch (e) { Logger.log('Limpeza filter views: ' + e.message); }

  const reqs = blocos.map(function (b, i) {
    return { addFilterView: { filter: {
      title: ('0' + (i + 1)).slice(-2) + ' — ' + b.titulo.substring(0, 45),
      range: { sheetId: sheetId,
               startRowIndex: b.linhaHeader - 1, endRowIndex: b.linhaFim,
               startColumnIndex: 0, endColumnIndex: nCols }
    } } };
  });
  Sheets.Spreadsheets.batchUpdate({ requests: reqs }, ss.getId());
  return reqs.length;
}

// ═══ IMPORTAÇÃO DE E-MAIL ═══════════════════════════════════════════════
function importarEmailParaAba_(assunto, nomeAba) {
  const threads = GmailApp.search('subject:"' + assunto + '" has:attachment', 0, 10);
  if (threads.length === 0) throw new Error('E-mail não encontrado: "' + assunto + '"');

  let msg = null, anexo = null;
  threads.forEach(function (th) {
    th.getMessages().forEach(function (m) {
      const anx = m.getAttachments().filter(function (a) {
        return /\.(xlsx?|html?|csv)$/i.test(a.getName()) ||
               /excel|spreadsheet|html|csv/i.test(a.getContentType());
      })[0];
      if (!anx) return;
      if (!msg || m.getDate() > msg.getDate()) { msg = m; anexo = anx; }
    });
  });
  if (!anexo) throw new Error('Anexo não encontrado no e-mail: "' + assunto + '"');

  const valores = converterAnexoParaValores_(anexo);
  if (!valores || valores.length === 0) throw new Error('Anexo vazio ou ilegível: "' + assunto + '"');

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let aba = ss.getSheetByName(nomeAba);
  if (!aba) aba = ss.insertSheet(nomeAba);
  aba.clear();
  aba.getRange(1, 1, valores.length, valores[0].length).setValues(valores);
  return { dataEmail: Utilities.formatDate(msg.getDate(), 'America/Manaus', 'dd/MM') };
}

function converterAnexoParaValores_(anexo) {
  const nome = anexo.getName();
  const blob = anexo.copyBlob();

  let amostra = '';
  try { amostra = blob.getDataAsString('UTF-8').substring(0, 1000).toLowerCase(); } catch (e) {}
  if (amostra.indexOf('<html') !== -1 || amostra.indexOf('<table') !== -1 || amostra.indexOf('<!doctype') !== -1) {
    const charset = /charset\s*=\s*["']?(iso-8859-1|windows-1252|latin1)/i.test(amostra)
      ? 'ISO-8859-1' : 'UTF-8';
    return parseHtmlTabela_(blob.getDataAsString(charset));
  }
  if (/\.csv$/i.test(nome)) return Utilities.parseCsv(blob.getDataAsString('ISO-8859-1'), ';');

  blob.setContentType(/\.xlsx$/i.test(nome)
    ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    : 'application/vnd.ms-excel');
  blob.setName('tmp_comae_' + Date.now() + (/\.xlsx$/i.test(nome) ? '.xlsx' : '.xls'));

  let fileId;
  if (typeof Drive.Files.insert === 'function') {
    fileId = Drive.Files.insert(
      { title: blob.getName(), mimeType: MimeType.GOOGLE_SHEETS }, blob, { convert: true }).id;
  } else {
    fileId = Drive.Files.create(
      { name: blob.getName(), mimeType: 'application/vnd.google-apps.spreadsheet' }, blob).id;
  }
  const tmp = SpreadsheetApp.openById(fileId);
  const valores = tmp.getSheets()[0].getDataRange().getValues();
  try { Drive.Files.remove(fileId); }
  catch (e) { DriveApp.getFileById(fileId).setTrashed(true); }
  return valores;
}

function parseHtmlTabela_(html) {
  const grid = [];
  const linhas = html.match(/<tr[\s\S]*?<\/tr>/gi) || [];
  let r = 0;
  linhas.forEach(function (tr) {
    const cels = tr.match(/<t[dh][\s\S]*?<\/t[dh]>/gi) || [];
    if (cels.length === 0) return;
    if (!grid[r]) grid[r] = [];
    let c = 0;
    cels.forEach(function (td) {
      while (grid[r][c] !== undefined) c++;
      const rs = parseInt((td.match(/rowspan\s*=\s*["']?(\d+)/i) || [0, '1'])[1], 10);
      const cs = parseInt((td.match(/colspan\s*=\s*["']?(\d+)/i) || [0, '1'])[1], 10);
      const txt = limparHtml_(td.replace(/^<t[dh][^>]*>/i, '').replace(/<\/t[dh]>$/i, ''));
      for (let i = 0; i < rs; i++) {
        for (let j = 0; j < cs; j++) {
          if (!grid[r + i]) grid[r + i] = [];
          grid[r + i][c + j] = (i === 0 && j === 0) ? txt : '';
        }
      }
      c += cs;
    });
    r++;
  });
  const larg = grid.reduce(function (m, l) { return Math.max(m, l ? l.length : 0); }, 0);
  return grid.filter(Boolean).map(function (l) {
    const nova = [];
    for (let i = 0; i < larg; i++) nova.push(l[i] === undefined ? '' : l[i]);
    return nova;
  });
}

function limparHtml_(s) {
  return String(s)
    .replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&quot;/gi, '"')
    .replace(/&#(\d+);/g, function (m, n) { return String.fromCharCode(parseInt(n, 10)); })
    .replace(/\s+/g, ' ').trim();
}

// UG "sem informação": código -9 ou nome contendo SEM INFORMACAO
function ehSemInfo_(cod, nome) {
  const c = String(cod || '').trim();
  if (c === '-9' || c === '-9.0' || /^-0*9$/.test(c)) return true;
  return /SEM INFORMAC/.test(normalizar_(nome));
}

function normalizar_(s) {
  return String(s == null ? '' : s).toUpperCase()
    .replace(/[ÁÀÂÃÄ]/g, 'A').replace(/[ÉÈÊË]/g, 'E').replace(/[ÍÌÎÏ]/g, 'I')
    .replace(/[ÓÒÔÕÖ]/g, 'O').replace(/[ÚÙÛÜ]/g, 'U').replace(/Ç/g, 'C')
    .replace(/\s+/g, ' ').trim();
}

// ═══ LEITURA DA BASE DE CRÉDITO (colunas FIXAS A–P, com fill-down) ══════
function detectarInicioCredito_(sheet) {
  const nCols = Math.max(sheet.getLastColumn(), 16);
  const lim = Math.min(60, sheet.getLastRow());
  const v = sheet.getRange(1, 1, lim, nCols).getValues();
  for (let r = 0; r < lim; r++) {
    const l = v[r];
    const temValor = parseValor_(l[CRE_VALOR]) !== 0;
    const opTxt = String(l[CRE_OP] || '').trim();
    const ehHeader = /OPERAC|MOVIM|EXECUTORA|RESPONSAVEL|NATUREZA|FAVORECIDO/.test(normalizar_(opTxt));
    const ehTotal = normalizar_(l[CRE_ACAO]) === 'TOTAL' || normalizar_(l[CRE_PI]) === 'TOTAL';
    if (temValor && opTxt !== '' && !ehHeader && !ehTotal) return r + 1;
  }
  return 6;
}

function lerBaseNC_(nomeAba) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(nomeAba);
  if (!sh) throw new Error('Aba "' + nomeAba + '" não encontrada.');

  const nCols = Math.max(sh.getLastColumn(), 16);
  const inicio = detectarInicioCredito_(sh);
  const brutos = sh.getRange(inicio, 1, sh.getLastRow() - inicio + 1, nCols).getValues();
  function cel(l, i) { return i >= 0 ? l[i] : ''; }

  const out = [];
  const aud = { somaPos: 0, somaNeg: 0, semNumero: 0, descartadasSemNC: 0 };
  // fill-down de TODAS as dimensões, inclusive a NC (Tesouro deixa em branco quando repete)
  let acaoCod = '', acaoNome = '', piCod = '';
  let opNome = '', ugExecCod = '', ugExecNome = '', dataAtual = '', ncAtual = '', descAtual = '';
  let ugRespCod = '', ugRespNome = '', ndCod = '', ndNome = '';
  let direfCod = '', direfNome = '', origCod = '', origNome = '';

  brutos.forEach(function (l) {
    if (normalizar_(l[CRE_ACAO]) === 'TOTAL' || normalizar_(l[CRE_PI]) === 'TOTAL') return;

    const vAcao = String(cel(l, CRE_ACAO) || '').trim().replace(/^'/, '');
    const vAcaoN = String(cel(l, CRE_ACAON) || '').trim();
    const vPiCod = String(cel(l, CRE_PI) || '').trim().replace(/^'/, '');
    const vOp = String(cel(l, CRE_OP) || '').trim();
    const vExec = String(cel(l, CRE_UGEXEC) || '').trim().replace(/^'/, '');
    const vExecN = String(cel(l, CRE_UGEXECN) || '').trim();
    const vData = cel(l, CRE_DATA);
    const vNc = String(cel(l, CRE_NC) || '').trim();
    const vDesc = String(cel(l, CRE_DESC) || '').trim();
    const vResp = String(cel(l, CRE_UGRESP) || '').trim().replace(/^'/, '');
    const vRespN = String(cel(l, CRE_UGRESPN) || '').trim();
    const vNd = String(cel(l, CRE_ND) || '').trim().replace(/^'/, '');
    const vNdN = String(cel(l, CRE_NDN) || '').trim();
    const vDiref = String(cel(l, CRE_DIREF) || '').trim().replace(/^'/, '');
    const vDirefN = String(cel(l, CRE_DIREFN) || '').trim();
    const vOrig = String(cel(l, CRE_ORIG) || '').trim().replace(/^'/, '');
    const vOrigN = String(cel(l, CRE_ORIGN) || '').trim();

    if (vAcao !== '') acaoCod = vAcao;
    if (vAcaoN !== '') acaoNome = vAcaoN;
    if (vPiCod !== '') piCod = vPiCod;
    if (vOp !== '') opNome = vOp;
    if (vExec !== '') ugExecCod = vExec;
    if (vExecN !== '') ugExecNome = vExecN;
    if (vData !== '' && vData !== null) dataAtual = vData;
    // NC só é válida no formato AAAANCxxxxxx (ex.: 2026NC003483).
    // ATENÇÃO: o Tesouro usa "-9" como marcador de "sem informação". Se guardássemos
    // esse "-9" como se fosse número de NC, TODAS essas linhas passariam a compartilhar
    // a mesma "NC" e se pareariam entre si, criando descentralizações inexistentes
    // (linhas de contrato/solicitação virando falsa contrapartida umas das outras).
    // Qualquer coisa fora do padrão vira SEM NC e não participa de nenhum pareamento.
    if (vNc !== '') {
      const mNc = vNc.match(/(\d{4}NC\d+)/i);
      ncAtual = mNc ? mNc[1] : '';
    }
    if (vDesc !== '') descAtual = vDesc;   // descrição em branco = igual à de cima
    if (vResp !== '') ugRespCod = vResp;
    if (vRespN !== '') ugRespNome = vRespN;
    if (vNd !== '') ndCod = vNd;
    if (vNdN !== '') ndNome = vNdN;
    if (vDiref !== '') direfCod = vDiref;
    if (vDirefN !== '') direfNome = vDirefN;
    if (vOrig !== '') origCod = vOrig;
    if (vOrigN !== '') origNome = vOrigN;

    const valor = parseValor_(cel(l, CRE_VALOR));
    if (valor === 0) return;   // linha sem movimento
    // descarta UG "sem informação" (-9 / SEM INFORMACAO) na responsável ou executora
    if (ehSemInfo_(ugRespCod, ugRespNome) || ehSemInfo_(ugExecCod, ugExecNome)) return;

    // ── FILTRO: só NOTAS DE CRÉDITO ────────────────────────────────────────
    // No relatório original do Tesouro havia um filtro exigindo "NC" na coluna de
    // Documento Origem. Sem ele, a base traz também movimentos que NÃO são nota de
    // crédito (empenhos, contratos, solicitações) — que chegam com "-9" e poluem as
    // abas, além de gerarem pares falsos.
    // Este filtro reproduz aquele comportamento no próprio script, para a planilha
    // ficar correta mesmo que o relatório venha sem o filtro.
    // Para desligar (se um dia o relatório voltar a vir filtrado), basta pôr
    // EXIGIR_NC_VALIDA = false lá em cima.
    if (EXIGIR_NC_VALIDA && !ncValida_(ncAtual)) { aud.descartadasSemNC++; return; }

    if (valor > 0) aud.somaPos += valor; else aud.somaNeg += Math.abs(valor);
    const numeroNC = ncAtual || 'SEM NC';
    if (numeroNC === 'SEM NC') aud.semNumero++;
    const mp = descAtual.match(/PEDIDO\s+NR\s+([0-9]+\/[A-Z0-9ÇÃÕÁÉÍÓÚ\.\-]+\/20\d{2})/i);

    out.push({
      acaoCod: acaoCod, acaoNome: acaoNome,
      operacao: operacaoEfetiva_(opNome || '(SEM OPERAÇÃO)', descAtual, piCod, acaoCod),
      piCod: piCod,
      ugExecCod: ugExecCod, ugExecNome: ugExecNome, ugExec: (ugExecCod ? ugExecCod + ' — ' : '') + ugExecNome,
      data: dataAtual,
      nc: numeroNC,
      descricao: descAtual,
      pedido: mp ? mp[1] : '—',
      ugRespCod: ugRespCod, ugRespNome: ugRespNome, ugResp: (ugRespCod ? ugRespCod + ' — ' : '') + ugRespNome,
      ndCod: ndCod, ndNome: ndNome,
      direfCod: direfCod, direfNome: direfNome,
      destino: (direfCod ? direfCod + ' — ' : '') + direfNome,
      origemCod: origCod, origemNome: origNome, origem: (origCod ? origCod + ' — ' : '') + origNome,
      subop: subOpDe_(opNome, descAtual),
      sinal: valor, valor: Math.abs(valor)
    });
  });

  definirAnoExercicio_(out);
  return { registros: classificarDestaques_(out), auditoria: aud, inicio: inicio };
}

// Exercício do painel: o ano mais recente com nota de crédito na base (definido ao ler a base). Em
// janeiro, quando o relatório trouxer a primeira NC do ano novo, o painel e a BD passam sozinhos para ele.
let ANO_EXERCICIO = String(new Date().getFullYear());
function definirAnoExercicio_(registros) {
  let max = '';
  registros.forEach(function (r) { const a = extrairAno_(r.data); if (/^[0-9]{4}$/.test(a) && a > max) max = a; });
  if (max) ANO_EXERCICIO = max;
  return ANO_EXERCICIO;
}

// ═══ CONSTRUTOR DAS ABAS DE CRÉDITO (com sub-blocos opcionais) ══════════
function construirAbaCredito_(cfg) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const registros = cfg.registros;
  const N = cfg.colunas.length;
  const colValor = cfg.colValor;
  const letraValor = String.fromCharCode(64 + colValor);
  const usaBloco = !!cfg.blocoOrdem;

  const mapa = {};
  registros.forEach(function (r) {
    if (!mapa[r.operacao]) mapa[r.operacao] = { nome: r.operacao, total: 0, itens: [] };
    mapa[r.operacao].total += r.sinal;   // líquido (com sinal) — precisa bater com o SUBTOTAL exibido
    mapa[r.operacao].itens.push(r);
  });
  const ops = Object.keys(mapa).map(function (k) { return mapa[k]; });
  ops.sort(function (a, b) { return b.total - a.total; });

  function ordenar(arr) {
    arr.sort(function (a, b) {
      const sa = a.subop || '', sb = b.subop || '';
      if (sa !== sb) return sa < sb ? -1 : 1;              // SUB-OP (CATRIMANI antes de ZIDA)
      const d = parseData_(a.data) - parseData_(b.data);   // depois, data crescente
      if (d !== 0) return d;
      if (a.nc !== b.nc) return a.nc < b.nc ? -1 : 1;
      if (a.ugExec !== b.ugExec) return a.ugExec < b.ugExec ? -1 : 1;
      return a.ndCod < b.ndCod ? -1 : 1;
    });
    return arr;
  }

  let aba = ss.getSheetByName(cfg.aba);
  if (aba) ss.deleteSheet(aba);
  aba = ss.insertSheet(cfg.aba);
  aba.setHiddenGridlines(true);
  cfg.colunas.forEach(function (c, i) { aba.setColumnWidth(i + 1, c.largura); });
  if (cfg.botao) aba.setColumnWidth(N + 1, 190);

  aba.getRange(1, 1, 2, N).setBackground(COR_AZUL_ESCURO);
  aba.getRange('A1').setValue(cfg.titulo)
    .setFontColor('#FFFFFF').setFontSize(14).setFontWeight('bold').setVerticalAlignment('middle')
    .setWrapStrategy(SpreadsheetApp.WrapStrategy.OVERFLOW);
  aba.getRange('A2').setValue(cfg.subtitulo + '  |  ' +
      Utilities.formatDate(new Date(), 'America/Manaus', 'dd/MM/yyyy HH:mm') +
      '  |  Filtros: Dados → Mudar visualização')
    .setFontColor('#D5DEE9').setFontSize(9).setFontStyle('italic').setVerticalAlignment('middle')
    .setWrapStrategy(SpreadsheetApp.WrapStrategy.OVERFLOW);
  aba.setRowHeight(1, 30).setRowHeight(2, 20);

  if (cfg.botao) {
    aba.getRange(1, N + 1).setValue('🔄 SINCRONIZAR')
      .setBackground(COR_VERDE).setFontColor('#FFFFFF').setFontSize(10).setFontWeight('bold')
      .setHorizontalAlignment('center').setVerticalAlignment('middle');
    aba.getRange(2, N + 1).insertCheckboxes().setBackground(COR_VERDE_CLARO)
      .setHorizontalAlignment('center').setVerticalAlignment('middle')
      .setNote('Baixa os e-mails e refaz todas as abas.');
    aba.getRange(1, N + 1, 2, 1)
      .setBorder(true, true, true, true, false, false, COR_VERDE, SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
  }

  desenharCards_(aba, cfg.cards);

  const linhaDados = 7;
  const linhas = [], fundos = [], notas = [], meta = [], blocos = [];
  const CAB = cfg.colunas.map(function (c) { return c.cab; });
  const idxDesc = cfg.colunas.map(function (c) { return c.tipo; }).indexOf('desc');

  let opAtualCatrimani = false;   // marca as linhas de dado da operação CATRIMANI
  function pushDado(r, corFundo) {
    linhas.push(cfg.colunas.map(function (c) {
      let v = r[c.campo];
      if (c.tipo === 'desc' && String(v || '').length > 60) v = String(v).substring(0, 60) + ' […]';
      return v === undefined ? '' : v;
    }));
    fundos.push(preencher_(corFundo, N));
    notas.push([idxDesc >= 0 ? (r.descricao || '') : '']);
    meta.push({ t: 'dado', catrimani: opAtualCatrimani });
  }

  ops.forEach(function (op) {
    const banner = preencher_('', N);
    banner[0] = '◆ ' + rotuloOperacao_(op.nome);
    banner[colValor - 1] = op.total;
    linhas.push(banner);
    fundos.push(preencher_(COR_AZUL_MEDIO, N)); notas.push(['']); meta.push({ t: 'banner' });

    const idxHeader = linhas.length;
    linhas.push(CAB.slice());
    fundos.push(preencher_(COR_AZUL_ESCURO, N)); notas.push(['']); meta.push({ t: 'header' });

    const idxPriOp = linhas.length;
    const ehCatrimani = RE_OP_CATRIMANI.test(normalizar_(op.nome));
    opAtualCatrimani = ehCatrimani;

    // agrupa os itens da operação por ANO da emissão (mais recente primeiro)
    const porAno = {};
    op.itens.forEach(function (r) {
      const ano = extrairAno_(r.data);
      if (!porAno[ano]) porAno[ano] = [];
      porAno[ano].push(r);
    });
    const anos = Object.keys(porAno).sort(function (a, b) { return a > b ? -1 : 1; });

    anos.forEach(function (ano) {
      // faixa divisória do ano
      const faixa = preencher_('', N);
      faixa[0] = '── ' + ano + ' ──';
      linhas.push(faixa);
      fundos.push(preencher_(COR_FAIXA_ANO, N)); notas.push(['']);
      meta.push({ t: 'ano', ano: ano });

      const priAno = linhas.length;

      // dentro do ano, agrupa por ND (código)
      const porND = {};
      porAno[ano].forEach(function (r) {
        const k = r.ndCod || '—';
        if (!porND[k]) porND[k] = [];
        porND[k].push(r);
      });
      const nds = Object.keys(porND).sort();

      nds.forEach(function (nd) {
        const itensND = porND[nd];
        // sub-faixa da ND (código + nome)
        const fx = preencher_('', N);
        fx[0] = itensND[0].ndNome ? ('▸ ' + itensND[0].ndNome) : ('ND ' + nd);
        linhas.push(fx);
        fundos.push(preencher_('#DDE6F0', N)); notas.push(['']);
        meta.push({ t: 'ndfaixa' });

        const priND = linhas.length;
        let tom = 0;
        ordenar(itensND).forEach(function (r) { pushDado(r, tom % 2 === 0 ? TOM_A : TOM_B); tom++; });
        const ultND = linhas.length - 1;

        // subtotal da ND
        const sn = preencher_('', N);
        sn[colValor - 2] = 'SUBTOTAL ND ' + nd;
        linhas.push(sn);
        fundos.push(preencher_('#ECF1F7', N)); notas.push(['']);
        meta.push({ t: 'subtotalnd', pri: priND, ult: ultND });
      });

      const ultAno = linhas.length - 1;

      // subtotal do ano
      const sa = preencher_('', N);
      sa[colValor - 2] = 'SUBTOTAL ' + ano;
      linhas.push(sa);
      fundos.push(preencher_('#E3EAF2', N)); notas.push(['']);
      meta.push({ t: 'subtotalano', pri: priAno, ult: ultAno });
    });

    const idxUltOp = linhas.length - 1;

    // subtotais por SUB-OP (apenas CATRIMANI): CATRIMANI e ZIDA
    if (ehCatrimani) {
      ['CATRIMANI', 'ZIDA'].forEach(function (sk) {
        const ss2 = preencher_('', N);
        ss2[colValor - 2] = 'SUBTOTAL ' + sk;
        linhas.push(ss2);
        fundos.push(preencher_('#E8EEF5', N)); notas.push(['']);
        meta.push({ t: 'subtotalsubop', subop: sk, pri: idxPriOp, ult: idxUltOp });
      });
    }

    const sub = preencher_('', N);
    sub[colValor - 2] = 'SUBTOTAL DA OPERAÇÃO';
    linhas.push(sub);
    fundos.push(preencher_(COR_AZUL_CLARO, N)); notas.push(['']);
    meta.push({ t: 'sub', pri: idxPriOp, ult: idxUltOp });

    linhas.push(preencher_('', N));
    fundos.push(preencher_('#FFFFFF', N)); notas.push(['']); meta.push({ t: 'vazio' });

    blocos.push({ titulo: rotuloOperacao_(op.nome), idxHeader: idxHeader, idxPri: idxPriOp, idxUlt: idxUltOp });
  });

  aba.getRange(linhaDados, 1, linhas.length, N).setValues(linhas)
    .setFontSize(9).setVerticalAlignment('middle').setBackgrounds(fundos)
    .setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);

  cfg.colunas.forEach(function (c, i) {
    const rng = aba.getRange(linhaDados, i + 1, linhas.length, 1);
    if (c.tipo === 'data') rng.setHorizontalAlignment('center').setNumberFormat('dd/mm/yyyy');
    else if (c.tipo === 'nc') rng.setHorizontalAlignment('center').setFontFamily('Roboto Mono');
    else if (c.tipo === 'pedido') rng.setHorizontalAlignment('center').setFontSize(8).setFontColor(COR_AZUL_ESCURO);
    else if (c.tipo === 'nd') rng.setHorizontalAlignment('center');
    else if (c.tipo === 'subop') rng.setHorizontalAlignment('center').setFontSize(8).setFontWeight('bold');
    else if (c.tipo === 'tag') rng.setHorizontalAlignment('center').setFontSize(7.5)
      .setFontWeight('bold').setFontColor(COR_AMBAR);
    else if (c.tipo === 'moeda') rng.setNumberFormat('R$ #,##0.00').setHorizontalAlignment('right').setFontColor(cfg.corValor);
    else if (c.tipo === 'desc' && idxDesc >= 0) rng.setNotes(notas);
    else if (c.tipo === 'ug' || c.tipo === 'origem') rng.setFontColor(COR_AZUL_ESCURO);
  });

  // destaque + dropdown editável (CATRIMANI/ZIDA) na coluna SUB-OP
  const colSub = cfg.colunas.map(function (c) { return c.tipo; }).indexOf('subop');
  const colNC  = cfg.colunas.map(function (c) { return c.tipo; }).indexOf('nc');
  if (colSub >= 0) {
    const rngSub = aba.getRange(linhaDados, colSub + 1, linhas.length, 1);
    aba.setConditionalFormatRules([
      SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('ZIDA')
        .setFontColor('#5B3E8E').setBackground('#EFE9F6').setRanges([rngSub]).build(),
      SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('CATRIMANI')
        .setFontColor(COR_AMBAR).setBackground(COR_AMBAR_CLARO).setRanges([rngSub]).build()
    ]);
    // dropdown editável em TODAS as linhas da operação CATRIMANI (inclusive as sem classificação)
    const regraDrop = SpreadsheetApp.newDataValidation()
      .requireValueInList(['CATRIMANI', 'ZIDA'], true).setAllowInvalid(true).build();
    meta.forEach(function (m, i) {
      if (m.t === 'dado' && m.catrimani) {
        aba.getRange(linhaDados + i, colSub + 1).setDataValidation(regraDrop);
      }
    });
  }

  // fórmulas de subtotal (SUBTOTAL ignora subtotais aninhados)
  const letraSub = colSub >= 0 ? String.fromCharCode(64 + colSub + 1) : '';
  meta.forEach(function (m, i) {
    const rr = linhaDados + i;
    if (m.t === 'subtotalnd' || m.t === 'subtotalano' || m.t === 'sub') {
      const rPri = linhaDados + m.pri, rUlt = linhaDados + m.ult;
      aba.getRange(rr, colValor).setFormula('=SUBTOTAL(9;' + letraValor + rPri + ':' + letraValor + rUlt + ')')
        .setNumberFormat('R$ #,##0.00').setHorizontalAlignment('right');
      aba.getRange(rr, colValor - 1).setHorizontalAlignment('right');
    }
    if (m.t === 'subtotalsubop' && letraSub) {
      // Soma por SUB-OP em toda a operação (atualiza se o usuário trocar o dropdown).
      // IMPORTANTE: o intervalo da operação também contém as linhas de SUBTOTAL (por ND
      // e por ano). Sem excluí-las, elas eram somadas junto e o subtotal da SUB-OP
      // estourava (CATRIMANI + ZIDA ficava MAIOR que o total da operação).
      // Filtro extra: só linhas com NOTA DE CRÉDITO preenchida = linhas de dado.
      const rPri = linhaDados + m.pri, rUlt = linhaDados + m.ult;
      const letraNC = colNC >= 0 ? String.fromCharCode(64 + colNC + 1) : '';
      const formula = letraNC
        ? '=SUMIFS(' + letraValor + rPri + ':' + letraValor + rUlt +
          ';' + letraSub + rPri + ':' + letraSub + rUlt + ';"' + m.subop + '"' +
          ';' + letraNC + rPri + ':' + letraNC + rUlt + ';"<>"' + ')'
        : '=SUMIF(' + letraSub + rPri + ':' + letraSub + rUlt +
          ';"' + m.subop + '";' + letraValor + rPri + ':' + letraValor + rUlt + ')';
      aba.getRange(rr, colValor).setFormula(formula)
        .setNumberFormat('R$ #,##0.00').setHorizontalAlignment('right');
      aba.getRange(rr, colValor - 1).setHorizontalAlignment('right');
      aba.getRange(rr, 1, 1, N).setFontColor(m.subop === 'ZIDA' ? '#5B3E8E' : COR_AMBAR)
        .setFontSize(9).setFontWeight('bold').setFontStyle('italic');
    }
    if (m.t === 'ano') {
      aba.getRange(rr, 1, 1, N).setFontColor(COR_AZUL_ESCURO).setFontSize(9).setFontWeight('bold')
        .setBorder(true, null, true, null, null, null, COR_AZUL_MEDIO, SpreadsheetApp.BorderStyle.SOLID);
      aba.setRowHeight(rr, 20);
    }
    if (m.t === 'ndfaixa') {
      aba.getRange(rr, 1, 1, N).merge();
      aba.getRange(rr, 1).setFontColor(COR_AZUL_MEDIO).setFontSize(8).setFontWeight('bold')
        .setHorizontalAlignment('left').setVerticalAlignment('middle')
        .setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
      aba.setRowHeight(rr, 18);
    }
    if (m.t === 'subtotalnd') {
      aba.getRange(rr, 1, 1, N).setFontColor('#5A6B7C').setFontSize(8).setFontStyle('italic');
    }
    if (m.t === 'subtotalano') {
      aba.getRange(rr, 1, 1, N).setFontColor(COR_AZUL_MEDIO).setFontSize(9).setFontWeight('bold').setFontStyle('italic');
    }
    if (m.t === 'sub') {
      aba.getRange(rr, 1, 1, N).setFontColor(COR_AZUL_ESCURO).setFontSize(9).setFontWeight('bold');
    }
  });

  const blocosFiltro = [];
  blocos.forEach(function (b) {
    const rH = linhaDados + b.idxHeader, rB = rH - 1;
    const rUlt = linhaDados + b.idxUlt;

    aba.getRange(rB, 1, 1, N).setFontColor('#FFFFFF').setFontSize(11).setFontWeight('bold')
      .setBorder(true, true, true, true, null, null, COR_AZUL_ESCURO, SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
    aba.getRange(rB, 1).setWrapStrategy(SpreadsheetApp.WrapStrategy.OVERFLOW).setHorizontalAlignment('left');
    aba.getRange(rB, colValor).setNumberFormat('R$ #,##0.00').setHorizontalAlignment('right').setFontColor('#FFFFFF');
    aba.setRowHeight(rB, 26);
    aba.getRange(rH, 1, 1, N).setFontColor('#FFFFFF').setFontSize(9).setFontWeight('bold')
      .setHorizontalAlignment('center').setWrap(true);
    aba.setRowHeight(rH, 30);

    blocosFiltro.push({ titulo: b.titulo, linhaHeader: rH, linhaFim: rUlt });
  });

  aba.setFrozenRows(0); aba.setFrozenColumns(0);
  aba.getRange('A1').activate();
  return { blocos: blocosFiltro, nCols: N };
}

// ═══ COLUNAS COMPARTILHADAS DO RECEBIDO ═════════════════════════════════
function colunasRecebido_() {
  return [
    { cab: 'DATA',            campo: 'data',      largura: 92,  tipo: 'data' },
    { cab: 'PEDIDO',          campo: 'pedido',    largura: 165, tipo: 'pedido' },
    { cab: 'NOTA DE CRÉDITO', campo: 'nc',        largura: 130, tipo: 'nc' },
    { cab: 'UG EXECUTORA',    campo: 'ugExec',    largura: 230, tipo: 'ug' },
    { cab: 'UG RESPONSÁVEL',  campo: 'ugResp',    largura: 230, tipo: 'ug' },
    { cab: 'ORIGEM (DESCENTRALIZOU)', campo: 'origem', largura: 225, tipo: 'origem' },
    { cab: 'ND',              campo: 'ndCod',     largura: 68,  tipo: 'nd' },
    { cab: 'DESCRIÇÃO ND',    campo: 'ndNome',    largura: 190, tipo: 'texto' },
    { cab: 'VALOR (R$)',      campo: 'sinal',     largura: 132, tipo: 'moeda' },
    { cab: 'DESCRIÇÃO',       campo: 'descricao', largura: 290, tipo: 'desc' }
  ];
}

// ═══ ABA: RECEBIDO COMAE-EMAER (UG Resp 120115) ═════════════════════════
function gerarAbaRecebidoComae_(registros) {
  const total = registros.reduce(function (s, r) { return s + r.sinal; }, 0);
  const nOps = contarDistintos_(registros, 'operacao');
  return construirAbaCredito_({
    aba: ABA_REC_COMAE,
    titulo: 'RECEBIDO PELO COMAE (120115) — VIA EMAER',
    subtitulo: 'Movimentações do COMAE (recebimento do EMAER, recolhimentos e trocas de ND)  |  Disponível = Recebido − Descentralizado − Empenhado',
    registros: registros,
    colValor: 10, corValor: COR_VERDE, botao: true,
    colunas: [
      { cab: 'DATA',            campo: 'data',      largura: 92,  tipo: 'data' },
      { cab: 'SUB-OP',          campo: 'subop',     largura: 96,  tipo: 'subop' },
      { cab: 'PEDIDO',          campo: 'pedido',    largura: 165, tipo: 'pedido' },
      { cab: 'NOTA DE CRÉDITO', campo: 'nc',        largura: 130, tipo: 'nc' },
      { cab: 'UG EXECUTORA',    campo: 'ugExec',    largura: 220, tipo: 'ug' },
      { cab: 'UG RESPONSÁVEL',  campo: 'ugResp',    largura: 220, tipo: 'ug' },
      { cab: 'ORIGEM (DESCENTRALIZOU)', campo: 'origem', largura: 215, tipo: 'origem' },
      { cab: 'ND',              campo: 'ndCod',     largura: 68,  tipo: 'nd' },
      { cab: 'DESCRIÇÃO ND',    campo: 'ndNome',    largura: 190, tipo: 'texto' },
      { cab: 'VALOR (R$)',      campo: 'sinal',     largura: 132, tipo: 'moeda' },
      { cab: 'DESCRIÇÃO',       campo: 'descricao', largura: 290, tipo: 'desc' }
    ],
    cards: [
      { col: 1, span: 3, t: 'TOTAL RECEBIDO PELO COMAE', v: total, m: true,  f: COR_VERDE_CLARO, c: COR_VERDE },
      { col: 4, span: 4, t: 'OPERAÇÕES',                 v: nOps,  m: false, f: COR_AZUL_SUAVE,  c: COR_AZUL_MEDIO },
      { col: 8, span: 4, t: 'NOTAS', v: registros.length, m: false, f: COR_AZUL_SUAVE, c: COR_AZUL_MEDIO }
    ]
  });
}

// ═══ ABA: RECEBIDO UNIDADES-EMAER (demais UGs) ══════════════════════════
function gerarAbaRecebidoUnidades_(registros) {
  const total = registros.reduce(function (s, r) { return s + r.sinal; }, 0);
  const nOps = contarDistintos_(registros, 'operacao');
  const nUge = contarDistintos_(registros, 'ugResp');
  return construirAbaCredito_({
    aba: ABA_REC_UNID,
    titulo: 'RECEBIDO POR OUTRAS UNIDADES — VIA EMAER',
    subtitulo: 'Positivos com "/EMAER-5SC2" e sem "/COMAE"  |  UG Responsável ≠ 120115',
    registros: registros,
    colValor: 9, corValor: COR_VERDE, botao: false,
    colunas: colunasRecebido_(),
    cards: [
      { col: 1, span: 3, t: 'TOTAL RECEBIDO (UNIDADES)', v: total, m: true,  f: COR_VERDE_CLARO, c: COR_VERDE },
      { col: 4, span: 2, t: 'OPERAÇÕES',                 v: nOps,  m: false, f: COR_AZUL_SUAVE,  c: COR_AZUL_MEDIO },
      { col: 6, span: 2, t: 'UNIDADES RESP.',            v: nUge,  m: false, f: COR_AZUL_SUAVE,  c: COR_AZUL_MEDIO },
      { col: 8, span: 2, t: 'NOTAS', v: registros.length, m: false, f: COR_AZUL_SUAVE, c: COR_AZUL_MEDIO }
    ]
  });
}

// ═══ ABA: DESCENTRALIZADO ═══════════════════════════════════════════════

// Remove pares que se anulam dentro da MESMA NC + MESMA ND (líquido zero).
// Não altera totais nem a distribuição por natureza de despesa.
function limparParesQueAnulam_(registros) {
  const soma = {};
  registros.forEach(function (r) {
    const k = r.nc + '|' + r.ndCod;
    soma[k] = (soma[k] || 0) + r.sinal;
  });
  return registros.filter(function (r) {
    return Math.abs(soma[r.nc + '|' + r.ndCod]) > 0.005;
  });
}

function gerarAbaDescentralizado_(registros) {
  const total = registros.reduce(function (s, r) { return s + r.sinal; }, 0);
  const nOps = contarDistintos_(registros, 'operacao');
  const nDest = contarDistintos_(registros, 'ugResp');

  return construirAbaCredito_({
    aba: ABA_DESCENTR,
    titulo: 'DESCENTRALIZADO — CRÉDITO DESCENTRALIZADO PELO COMAE',
    subtitulo: 'Saídas do COMAE (positivas, na ND de saída) e devoluções das unidades (negativas)  |  o total é o que está com as unidades',
    registros: registros,
    colValor: 9,
    corValor: COR_VERMELHO,
    botao: false,
    colunas: [
      { cab: 'DATA',            campo: 'data',      largura: 92,  tipo: 'data' },
      { cab: 'SUB-OP',          campo: 'subop',     largura: 96,  tipo: 'subop' },
      { cab: 'PEDIDO',          campo: 'pedido',    largura: 165, tipo: 'pedido' },
      { cab: 'NOTA DE CRÉDITO', campo: 'nc',        largura: 130, tipo: 'nc' },
      { cab: 'UG EXECUTORA',    campo: 'ugExec',    largura: 225, tipo: 'ug' },
      { cab: 'UG DESTINO (RECEBEU)', campo: 'ugResp', largura: 235, tipo: 'origem' },
      { cab: 'ND',              campo: 'ndCod',     largura: 68,  tipo: 'nd' },
      { cab: 'DESCRIÇÃO ND',    campo: 'ndNome',    largura: 195, tipo: 'texto' },
      { cab: 'VALOR (R$)',      campo: 'sinal',     largura: 132, tipo: 'moeda' },
      { cab: 'DESCRIÇÃO',       campo: 'descricao', largura: 300, tipo: 'desc' }
    ],
    cards: [
      { col: 1, span: 2, t: 'TOTAL DESCENTRALIZADO', v: total, m: true,  f: COR_VERM_CLARO, c: COR_VERMELHO },
      { col: 3, span: 2, t: 'OPERAÇÕES',             v: nOps,  m: false, f: COR_AZUL_SUAVE, c: COR_AZUL_MEDIO },
      { col: 5, span: 2, t: 'UNIDADES DESTINO',      v: nDest, m: false, f: COR_AZUL_SUAVE, c: COR_AZUL_MEDIO },
      { col: 7, span: 3, t: 'NOTAS', v: registros.length, m: false, f: COR_AZUL_SUAVE, c: COR_AZUL_ESCURO }
    ]
  });
}

// ═══ BASES SEM FORMATAÇÃO PARA POWER BI (ocultas) ═══════════════════════
function gerarBaseCreditoPBI_(registros) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let aba = ss.getSheetByName(ABA_BD_CRED);
  if (aba) ss.deleteSheet(aba);
  aba = ss.insertSheet(ABA_BD_CRED);

  // ATENÇÃO: NÃO criar aqui coluna chamada EH_COMAE — o modelo do Power BI já tem uma
  // COLUNA CALCULADA com esse nome na BD_CREDITO, e nomes repetidos quebram a
  // atualização ("O nome 'EH_COMAE' já está em uso").
  // A identificação do COMAE no BI é feita pela própria coluna calculada, a partir de
  // UG_RESP_COD = 120115.
  const cab = ['OPERACAO', 'UG_EXEC_COD', 'UG_EXEC_NOME', 'DATA', 'NC', 'DESCRICAO',
               'UG_RESP_COD', 'UG_RESP_NOME', 'ND_COD', 'ND_NOME', 'FAVORECIDO_COD', 'FAVORECIDO_NOME',
               'ORIGEM_COD', 'ORIGEM_NOME', 'VALOR', 'VALOR_ABS', 'TIPO', 'RECEBEDOR', 'PEDIDO',
               'ACAO_COD', 'ACAO_NOME', 'PI_COD'];
  const linhas = [cab];
  registros.forEach(function (r) {
    if (extrairAno_(r.data) !== ANO_EXERCICIO) return;   // painel só usa o exercício
    linhas.push([
      r.operacao, r.ugExecCod, r.ugExecNome, r.data, r.nc, r.descricao,
      r.ugRespCod, r.ugRespNome, r.ndCod, r.ndNome, r.direfCod, r.direfNome,
      r.origemCod, r.origemNome, r.sinal, r.valor,
      r.sinal > 0 ? 'RECEBIDO' : 'DESCENTRALIZADO',
      r.ugRespCod === UG_COMAE ? 'COMAE' : 'OUTRAS', r.pedido,
      r.acaoCod, r.acaoNome, r.piCod || ''
    ]);
  });
  aba.getRange(1, 1, linhas.length, cab.length).setValues(linhas);
  aba.getRange(1, 1, 1, cab.length).setFontWeight('bold');
  return aba;
}

function gerarBaseEmpenhosPBI_(dados) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let aba = ss.getSheetByName(ABA_BD_EMP);
  if (aba) ss.deleteSheet(aba);
  aba = ss.insertSheet(ABA_BD_EMP);

  const cab = ['OPERACAO', 'UG_EXEC_COD', 'UG_EXEC_NOME', 'UG_RESP_COD', 'UG_RESP_NOME',
               'ND_COD', 'ND_NOME', 'DISPONIVEL', 'A_LIQUIDAR', 'EM_LIQUIDACAO',
               'LIQ_A_PAGAR', 'PAGO', 'TOTAL', 'ACAO_COD', 'ACAO_NOME', 'PI_COD'];
  const linhas = [cab];
  dados.forEach(function (d) {
    linhas.push([
      d.operacao, d.ugExecCod, d.ugExecNome, d.ugRespCod, d.ugRespNome,
      d.ndCod, d.ndDesc, d.disp, d.aLiq, d.emLiq, d.liqP, d.pgs, d.total,
      d.acaoCod, d.acaoNome, d.piCod || ''
    ]);
  });
  aba.getRange(1, 1, linhas.length, cab.length).setValues(linhas);
  aba.getRange(1, 1, 1, cab.length).setFontWeight('bold');
  return aba;
}

// ═══ EMPENHOS ═══════════════════════════════════════════════════════════
function detectarInicioEmpenhos_(sheet) {
  const nCols = Math.max(sheet.getLastColumn(), 18);
  const lim = Math.min(250, sheet.getLastRow());
  const v = sheet.getRange(1, 1, lim, nCols).getValues();
  for (let r = 0; r < lim; r++) {
    const l = v[r];
    let temValor = false;
    [EMP_COL_DISP, EMP_COL_ALIQ, EMP_COL_EMLIQ, EMP_COL_LIQP, EMP_COL_PAGO].forEach(function (c) {
      if (parseValor_(l[c]) !== 0) temValor = true;
    });
    const temOp = String(l[EMP_COL_OP] || '').trim() !== '';
    const colA = String(l[EMP_COL_ND] || '').trim().replace(/^'/, '');
    const aOk = colA === '' || /^[34]\d{5}$/.test(colA);
    const ehTotalE = normalizar_(l[EMP_COL_ACAO]) === 'TOTAL' || normalizar_(l[EMP_COL_ND]) === 'TOTAL';
    if (temValor && temOp && aOk && !ehTotalE) return r + 1;
  }
  return 81;
}

function lerEmpenhos_(creditoDestaques) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const s = ss.getSheetByName(ABA_DADOS_EMP);
  if (!s) throw new Error('Dados do e-mail "' + ASSUNTO_EMPENHOS + '" ainda não importados.');

  const nCols = Math.max(s.getLastColumn(), 18);
  const inicio = detectarInicioEmpenhos_(s);
  const M = {
    inicio: inicio, nd: EMP_COL_ND, ndNome: EMP_COL_NDDSC,
    ugExec: EMP_COL_UGEXEC, ugExecNome: EMP_COL_UGEXECN,
    pi: EMP_COL_OP, ugResp: EMP_COL_UGRESP, ugRespNome: EMP_COL_UGRESPN,
    disp: EMP_COL_DISP, aLiquidar: EMP_COL_ALIQ, emLiq: EMP_COL_EMLIQ,
    liqAPagar: EMP_COL_LIQP, pagos: EMP_COL_PAGO, desc: EMP_COL_DESC
  };

  const brutos = s.getRange(inicio, 1, s.getLastRow() - inicio + 1, nCols).getValues();
  function cel(l, i) { return i >= 0 ? l[i] : ''; }

  const dados = [];
  let acaoCod = '', acaoNome = '';
  let piCod = '', piNome = '', ugExecCod = '', ugExecNome = '', ugRespCod = '', ugRespNome = '';
  let ndCod = '', ndDesc = '', descAtual = '';

  brutos.forEach(function (l) {
    if (normalizar_(l[EMP_COL_ACAO]) === 'TOTAL' || normalizar_(l[EMP_COL_ND]) === 'TOTAL') return;
    const vAcao = String(cel(l, EMP_COL_ACAO) || '').trim().replace(/^'/, '');
    const vAcaoN = String(cel(l, EMP_COL_ACAON) || '').trim();
    const vPi = String(cel(l, M.pi) || '').trim();
    const vPiCod = String(cel(l, EMP_COL_PI) || '').trim().replace(/^'/, '');
    const vExec = String(cel(l, M.ugExec) || '').trim().replace(/^'/, '');
    const vExecN = String(cel(l, M.ugExecNome) || '').trim();
    const vResp = String(cel(l, M.ugResp) || '').trim().replace(/^'/, '');
    const vRespN = String(cel(l, M.ugRespNome) || '').trim();
    const vNd = String(cel(l, M.nd) || '').trim().replace(/^'/, '');
    const vNdD = String(cel(l, M.ndNome) || '').trim();
    const vDesc = String(cel(l, M.desc) || '').trim();

    // fill-down: célula em branco = igual à de cima (TODAS as dimensões)
    if (vAcao !== '') acaoCod = vAcao;
    if (vAcaoN !== '') acaoNome = vAcaoN;
    if (vPi !== '') piNome = vPi;
    if (vPiCod !== '') piCod = vPiCod;
    if (vExec !== '') ugExecCod = vExec;
    if (vExecN !== '') ugExecNome = vExecN;
    if (vResp !== '') ugRespCod = vResp;
    if (vRespN !== '') ugRespNome = vRespN;
    if (vNd !== '') ndCod = vNd;
    if (vNdD !== '') ndDesc = vNdD;
    if (vDesc !== '') descAtual = vDesc;

    // PI DESTAQUES fora das ações de operação: a execução só entra onde houve crédito do COMAE em 2026
    // (mesma UGR, ND e ação) e é dividida entre os eventos na proporção desse crédito. Sem crédito é
    // execução de outras unidades ou de outros órgãos (ex.: IAE na 219W) e fica de fora.
    let partes = null;
    if (ehDestaqueEvento_(piCod, acaoCod)) {
      const cred = creditoDestaques && creditoDestaques[ugRespCod + '|' + ndCod + '|' + acaoCod];
      if (!cred) return;
      let soma = 0;
      Object.keys(cred).forEach(function (ev) { if (cred[ev] > 0) soma += cred[ev]; });
      if (!(soma > 0.005)) return;
      partes = Object.keys(cred).filter(function (ev) { return cred[ev] > 0; })
        .map(function (ev) { return { op: ev, fator: cred[ev] / soma }; });
    }
    const disp = parseValor_(cel(l, M.disp));
    const aLiq = parseValor_(cel(l, M.aLiquidar));
    const emLiq = parseValor_(cel(l, M.emLiq));
    const liqP = parseValor_(cel(l, M.liqAPagar));
    const pgs  = parseValor_(cel(l, M.pagos));
    if (disp === 0 && aLiq === 0 && emLiq === 0 && liqP === 0 && pgs === 0) return;

    // descarta UG "sem informação": código -9 ou nome SEM INFORMACAO
    if (ehSemInfo_(ugRespCod, ugRespNome) || ehSemInfo_(ugExecCod, ugExecNome)) return;

    (partes || [{ op: null, fator: 1 }]).forEach(function (p) {
      const f = p.fator;
      dados.push({
        acaoCod: acaoCod, acaoNome: acaoNome,
        operacao: p.op || operacaoEfetiva_(piNome || '(SEM OPERAÇÃO)', descAtual, piCod, acaoCod),
        piCod: piCod,
        ugExecCod: ugExecCod, ugExecNome: ugExecNome,
        ugRespCod: ugRespCod, ugRespNome: ugRespNome,
        ugExec: (ugExecCod ? ugExecCod + ' — ' : '') + ugExecNome,
        ugResp: (ugRespCod ? ugRespCod + ' — ' : '') + ugRespNome,
        ndCod: ndCod || '—', ndDesc: ndDesc,
        descricao: descAtual,
        subop: subOpDe_(piNome || '', descAtual),
        disp: disp * f, aLiq: aLiq * f, emLiq: emLiq * f, liqP: liqP * f, pgs: pgs * f,
        total: (disp + aLiq + emLiq + liqP + pgs) * f
      });
    });
  });

  return { registros: dados, mapa: M };
}

function gerarAbaExecOrc_(dados, nomeAba, titulo, comSubOp) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!dados || dados.length === 0) {
    const antiga = ss.getSheetByName(nomeAba);
    if (antiga) ss.deleteSheet(antiga);
    return null;   // sem dados para este grupo → não cria a aba
  }

  const mapa = {};
  dados.forEach(function (d) {
    const sub = comSubOp ? (d.subop || '') : '';
    const k = d.operacao + '¦' + d.ugExecCod + '¦' + d.ugRespCod + '¦' + d.ndCod + '¦' + sub;
    if (!mapa[k]) {
      mapa[k] = { operacao: d.operacao, ugExec: d.ugExec, ugResp: d.ugResp, subop: sub,
                  ndCod: d.ndCod, ndDesc: d.ndDesc, disp: 0, aLiq: 0, emLiq: 0, liqP: 0, pgs: 0 };
    }
    const r = mapa[k];
    if (!r.ndDesc && d.ndDesc) r.ndDesc = d.ndDesc;
    r.disp += d.disp; r.aLiq += d.aLiq; r.emLiq += d.emLiq; r.liqP += d.liqP; r.pgs += d.pgs;
  });

  const itens = Object.keys(mapa).map(function (k) {
    const r = mapa[k];
    r.total = r.disp + r.aLiq + r.emLiq + r.liqP + r.pgs;
    return r;
  }).filter(function (r) {
    return r.disp !== 0 || r.aLiq !== 0 || r.emLiq !== 0 || r.liqP !== 0 || r.pgs !== 0;
  });
  if (itens.length === 0) {
    const antiga = ss.getSheetByName(nomeAba);
    if (antiga) ss.deleteSheet(antiga);
    return null;
  }

  const porOp = {};
  itens.forEach(function (r) {
    if (!porOp[r.operacao]) porOp[r.operacao] = { nome: r.operacao, total: 0, itens: [] };
    porOp[r.operacao].total += r.total;
    porOp[r.operacao].itens.push(r);
  });
  const ops = Object.keys(porOp).map(function (k) { return porOp[k]; });
  ops.forEach(function (op) {
    op.itens.sort(function (a, b) {
      if (comSubOp && a.subop !== b.subop) return a.subop < b.subop ? -1 : 1;   // SUB-OP primeiro
      if (a.ugExec !== b.ugExec) return a.ugExec < b.ugExec ? -1 : 1;
      if (a.ugResp !== b.ugResp) return a.ugResp < b.ugResp ? -1 : 1;
      return a.ndCod < b.ndCod ? -1 : 1;
    });
  });
  ops.sort(function (a, b) { return b.total - a.total; });

  const tDisp = itens.reduce(function (s, r) { return s + r.disp; }, 0);
  const tALiq = itens.reduce(function (s, r) { return s + r.aLiq; }, 0);
  const tEmL  = itens.reduce(function (s, r) { return s + r.emLiq; }, 0);
  const tLiqP = itens.reduce(function (s, r) { return s + r.liqP; }, 0);
  const tPgs  = itens.reduce(function (s, r) { return s + r.pgs; }, 0);
  const tGer  = tDisp + tALiq + tEmL + tLiqP + tPgs;
  const nUn   = contarDistintos_(itens, 'ugExec');

  const N = comSubOp ? 11 : 10;
  const CAB = comSubOp
    ? ['SUB-OP', 'UG EXECUTORA', 'UG RESPONSÁVEL', 'ND', 'DESCRIÇÃO ND', 'DISPONÍVEL (R$)',
       'A LIQUIDAR (R$)', 'EM LIQUIDAÇÃO (R$)', 'LIQ. A PAGAR (R$)', 'PAGO (R$)', 'TOTAL RECEBIDO (R$)']
    : ['UG EXECUTORA', 'UG RESPONSÁVEL', 'ND', 'DESCRIÇÃO ND', 'DISPONÍVEL (R$)',
       'A LIQUIDAR (R$)', 'EM LIQUIDAÇÃO (R$)', 'LIQ. A PAGAR (R$)', 'PAGO (R$)', 'TOTAL RECEBIDO (R$)'];
  const colTotal = N;          // TOTAL é sempre a última coluna
  const colValIni = N - 5;     // 1ª coluna de valor (DISPONÍVEL)

  let aba = ss.getSheetByName(nomeAba);
  if (aba) ss.deleteSheet(aba);
  aba = ss.insertSheet(nomeAba);
  aba.setHiddenGridlines(true);
  const larguras = comSubOp
    ? [96, 230, 230, 68, 190, 120, 118, 128, 128, 118, 148]
    : [230, 230, 68, 190, 120, 118, 128, 128, 118, 148];
  larguras.forEach(function (w, i) { aba.setColumnWidth(i + 1, w); });

  aba.getRange(1, 1, 2, N).setBackground(COR_AZUL_ESCURO);
  aba.getRange('A1').setValue(titulo + '  —  OP › UG EXEC › UG RESP › ND')
    .setFontColor('#FFFFFF').setFontSize(14).setFontWeight('bold').setVerticalAlignment('middle')
    .setWrapStrategy(SpreadsheetApp.WrapStrategy.OVERFLOW);
  aba.getRange('A2').setValue('Total = Disponível + A Liquidar + Em Liquidação + Liq. a Pagar + Pago  |  ' +
      Utilities.formatDate(new Date(), 'America/Manaus', 'dd/MM/yyyy HH:mm') +
      '  |  Filtros: Dados → Mudar visualização')
    .setFontColor('#D5DEE9').setFontSize(9).setFontStyle('italic').setVerticalAlignment('middle')
    .setWrapStrategy(SpreadsheetApp.WrapStrategy.OVERFLOW);
  aba.setRowHeight(1, 30).setRowHeight(2, 20);

  desenharCards_(aba, [
    { col: 1, span: 2, t: 'TOTAL RECEBIDO PELAS UNIDADES', v: tGer,  m: true,  f: COR_AZUL_SUAVE,  c: COR_AZUL_ESCURO },
    { col: 3, span: 2, t: 'CRÉDITO DISPONÍVEL',            v: tDisp, m: true,  f: COR_VERDE_CLARO, c: COR_VERDE },
    { col: 5, span: 3, t: 'EMPENHADO (A LIQ + EM LIQ + LIQ A PAGAR)', v: tALiq + tEmL + tLiqP, m: true, f: COR_AMBAR_CLARO, c: COR_AMBAR },
    { col: 8, span: 3, t: 'PAGO',                          v: tPgs,  m: true,  f: COR_VERDE_CLARO, c: COR_VERDE }
  ]);

  const linhaDados = 7;
  const linhas = [], fundos = [], meta = [], blocos = [];

  function linhaDado(r) {
    return comSubOp
      ? [r.subop, r.ugExec, r.ugResp, r.ndCod, r.ndDesc, r.disp, r.aLiq, r.emLiq, r.liqP, r.pgs, r.total]
      : [r.ugExec, r.ugResp, r.ndCod, r.ndDesc, r.disp, r.aLiq, r.emLiq, r.liqP, r.pgs, r.total];
  }

  ops.forEach(function (op) {
    const banner = preencher_('', N);
    banner[0] = '◆ ' + rotuloOperacao_(op.nome); banner[colTotal - 1] = op.total;
    linhas.push(banner); fundos.push(preencher_(COR_AZUL_MEDIO, N)); meta.push({ t: 'banner' });

    const idxHeader = linhas.length;
    linhas.push(CAB.slice()); fundos.push(preencher_(COR_AZUL_ESCURO, N)); meta.push({ t: 'header' });

    const idxPri = linhas.length;
    let tom = 0, ugAnterior = null, respAnterior = null;
    op.itens.forEach(function (r) {
      const trocouUg = (r.ugExec !== ugAnterior);
      const trocouResp = (r.ugResp !== respAnterior);
      if (trocouUg && ugAnterior !== null) tom++;
      ugAnterior = r.ugExec; respAnterior = r.ugResp;
      linhas.push(linhaDado(r));
      fundos.push(preencher_(tom % 2 === 0 ? TOM_A : TOM_B, N));
      meta.push({ t: 'dado', novoUg: trocouUg, novoResp: trocouResp });
    });
    const idxUlt = linhas.length - 1;

    // subtotais por SUB-OP (só na aba com SUB-OP, e só quando há classificação CATRIMANI/ZIDA)
    if (comSubOp) {
      const temSub = op.itens.some(function (r) { return r.subop === 'CATRIMANI' || r.subop === 'ZIDA'; });
      if (temSub) {
        ['CATRIMANI', 'ZIDA'].forEach(function (sk) {
          const ss2 = preencher_('', N);
          ss2[colValIni - 2] = 'SUBTOTAL ' + sk;
          linhas.push(ss2); fundos.push(preencher_('#E8EEF5', N));
          meta.push({ t: 'subsubop', subop: sk, pri: idxPri, ult: idxUlt });
        });
      }
    }

    const sub = preencher_('', N); sub[colValIni - 2] = 'SUBTOTAL DA OPERAÇÃO';
    linhas.push(sub); fundos.push(preencher_(COR_AZUL_CLARO, N)); meta.push({ t: 'sub' });
    linhas.push(preencher_('', N)); fundos.push(preencher_('#FFFFFF', N)); meta.push({ t: 'vazio' });

    blocos.push({ titulo: rotuloOperacao_(op.nome), idxHeader: idxHeader, idxPri: idxPri, idxUlt: idxUlt, idxSub: linhas.length - 2 });
  });

  aba.getRange(linhaDados, 1, linhas.length, N).setValues(linhas)
    .setFontSize(9).setVerticalAlignment('middle').setBackgrounds(fundos)
    .setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
  const cUgIni = comSubOp ? 2 : 1;                 // 1ª coluna de texto de UG
  aba.getRange(linhaDados, cUgIni, linhas.length, 2).setFontColor(COR_AZUL_ESCURO);
  aba.getRange(linhaDados, colValIni - 2, linhas.length, 1).setHorizontalAlignment('center').setFontWeight('bold'); // ND
  aba.getRange(linhaDados, colValIni, linhas.length, 6).setNumberFormat('R$ #,##0.00').setHorizontalAlignment('right');
  aba.getRange(linhaDados, colValIni,     linhas.length, 1).setFontColor(COR_VERDE);
  aba.getRange(linhaDados, colValIni + 1, linhas.length, 1).setFontColor(COR_AMBAR);
  aba.getRange(linhaDados, colValIni + 2, linhas.length, 1).setFontColor(COR_AMBAR);
  aba.getRange(linhaDados, colValIni + 3, linhas.length, 1).setFontColor(COR_AZUL_MEDIO);
  aba.getRange(linhaDados, colValIni + 4, linhas.length, 1).setFontColor(COR_VERDE);
  aba.getRange(linhaDados, colTotal,      linhas.length, 1).setFontColor(COR_AZUL_ESCURO).setFontWeight('bold');
  if (comSubOp) {
    const rngSub = aba.getRange(linhaDados, 1, linhas.length, 1);
    // a formatação condicional pode valer para toda a coluna (só pinta CATRIMANI/ZIDA)
    aba.setConditionalFormatRules([
      SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('ZIDA')
        .setFontColor('#5B3E8E').setBackground('#EFE9F6').setRanges([rngSub]).build(),
      SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('CATRIMANI')
        .setFontColor(COR_AMBAR).setBackground(COR_AMBAR_CLARO).setRanges([rngSub]).build()
    ]);
    // IMPORTANTE: centralizar/reduzir fonte SÓ nas linhas de dado. Se aplicar na coluna
    // inteira, o texto do banner (nome da operação, que fica na coluna A e transborda)
    // é centralizado numa coluna estreita e aparece CORTADO.
    meta.forEach(function (m, i) {
      if (m.t !== 'dado') return;
      aba.getRange(linhaDados + i, 1)
        .setHorizontalAlignment('center').setFontSize(8).setFontWeight('bold');
    });
  }

  const letraSub = comSubOp ? 'A' : '';
  const letraValIni = String.fromCharCode(64 + colValIni);

  // subtotais por SUB-OP (SUMIFS pela coluna SUB-OP)
  meta.forEach(function (m, i) {
    if (m.t !== 'subsubop' || !letraSub) return;
    const rr = linhaDados + i, rPri = linhaDados + m.pri, rUlt = linhaDados + m.ult;
    for (let k = 0; k < 6; k++) {
      const L = String.fromCharCode(64 + colValIni + k);
      aba.getRange(rr, colValIni + k).setFormula('=SUMIFS(' + L + rPri + ':' + L + rUlt +
        ';' + letraSub + rPri + ':' + letraSub + rUlt + ';"' + m.subop + '")')
        .setNumberFormat('R$ #,##0.00').setHorizontalAlignment('right');
    }
    aba.getRange(rr, 1, 1, N).setFontColor(m.subop === 'ZIDA' ? '#5B3E8E' : COR_AMBAR)
      .setFontSize(9).setFontWeight('bold').setFontStyle('italic');
  });

  const blocosFiltro = [];
  blocos.forEach(function (b) {
    const rH = linhaDados + b.idxHeader, rB = rH - 1;
    const rPri = linhaDados + b.idxPri, rUlt = linhaDados + b.idxUlt, rS = linhaDados + b.idxSub;
    for (let k = 0; k < 6; k++) {
      const L = String.fromCharCode(64 + colValIni + k);
      aba.getRange(rS, colValIni + k).setFormula('=SUBTOTAL(9;' + L + rPri + ':' + L + rUlt + ')')
        .setNumberFormat('R$ #,##0.00').setHorizontalAlignment('right');
    }
    aba.getRange(rB, 1, 1, N).setFontColor('#FFFFFF').setFontSize(11).setFontWeight('bold')
      .setBorder(true, true, true, true, null, null, COR_AZUL_ESCURO, SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
    aba.getRange(rB, 1).setWrapStrategy(SpreadsheetApp.WrapStrategy.OVERFLOW)
      .setHorizontalAlignment('left').setFontSize(11);
    aba.getRange(rB, colTotal).setNumberFormat('R$ #,##0.00').setHorizontalAlignment('right').setFontColor('#FFFFFF');
    aba.setRowHeight(rB, 26);
    aba.getRange(rH, 1, 1, N).setFontColor('#FFFFFF').setFontSize(9).setFontWeight('bold')
      .setHorizontalAlignment('center').setWrap(true);
    aba.setRowHeight(rH, 32);
    aba.getRange(rS, 1, 1, N).setFontColor(COR_AZUL_ESCURO).setFontSize(9).setFontWeight('bold');
    aba.getRange(rS, colValIni - 1).setHorizontalAlignment('right');
    aba.getRange(rH, 1, rS - rH + 1, N)
      .setBorder(true, true, true, true, null, null, COR_BORDA, SpreadsheetApp.BorderStyle.SOLID);
    blocosFiltro.push({ titulo: b.titulo, linhaHeader: rH, linhaFim: rUlt });
  });

  meta.forEach(function (m, i) {
    if (m.t !== 'dado') return;
    if (m.novoUg) {
      aba.getRange(linhaDados + i, 1, 1, N)
        .setBorder(true, null, null, null, null, null, COR_AZUL_MEDIO, SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
    } else if (m.novoResp) {
      aba.getRange(linhaDados + i, cUgIni, 1, N - cUgIni + 1)
        .setBorder(true, null, null, null, null, null, COR_BORDA, SpreadsheetApp.BorderStyle.DOTTED);
    }
  });

  aba.setFrozenRows(0); aba.setFrozenColumns(0);
  aba.getRange('A1').activate();
  return { blocos: blocosFiltro, nCols: N };
}

// ═══ DIAGNÓSTICO ════════════════════════════════════════════════════════
function diagnosticarBase() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const out = [];
  out.push('Sheets API: ' + (typeof Sheets === 'undefined' ? '✖' : '✔') +
           '   |   Drive API: ' + (typeof Drive === 'undefined' ? '✖' : '✔'));

  const sh = ss.getSheetByName(ABA_ORIGEM);
  if (sh) {
    const base = lerBaseNC_(ABA_ORIGEM);
    const ncCoopEmaer = construirSetsCoop_(base.registros);
    const ncEntraUnidade = {};
    base.registros.forEach(function (r) {
      if (r.sinal > 0 && r.ugRespCod !== UG_COMAE && chaveNC_(r)) ncEntraUnidade[chaveNC_(r)] = true;
    });
    const chaveRecebidaPositiva = {};
    base.registros.forEach(function (r) {
      if (ehRecebidoPositivo_(r, ncCoopEmaer)) chaveRecebidaPositiva[r.ugRespCod + '|' + r.nc] = true;
    });
    function ehRec(r) {
      return ehRecebidoLinha_(r, ncCoopEmaer, chaveRecebidaPositiva, ncEntraUnidade);
    }
    let comae = 0, outras = 0, sComae = 0, sOutras = 0;
    const ncSaiComae = {};
    base.registros.forEach(function (r) { if (r.sinal < 0 && r.ugRespCod === UG_COMAE) ncSaiComae[chaveNC_(r)] = true; });
    let desc = 0, sDesc = 0;
    base.registros.forEach(function (r) {
      if (ehRec(r)) {
        if (r.ugRespCod === UG_COMAE) { comae++; sComae += r.sinal; } else { outras++; sOutras += r.sinal; }
      }
      if (r.sinal > 0 && r.ugRespCod !== UG_COMAE && ncValida_(r.nc) && ncSaiComae[chaveNC_(r)]) { desc++; sDesc += r.sinal; }
    });
    // ── VALIDAÇÃO DE LAYOUT ───────────────────────────────────────────────
    // O script lê as colunas por POSIÇÃO. Se o relatório do Tesouro ganhar ou perder
    // colunas, tudo desloca e os dados saem errados sem aviso. Esta checagem confere
    // se as colunas-chave contêm o tipo de dado esperado.
    try {
      const amostra = base.registros.slice(0, 30);
      const probs = [];
      const okNC = amostra.some(function (r) { return ncValida_(r.nc); });
      const okData = amostra.some(function (r) { return extrairAno_(r.data) !== 'S/ ANO'; });
      const okND = amostra.some(function (r) { return /^\d{6}$/.test(String(r.ndCod || '')); });
      const okUG = amostra.some(function (r) { return /^\d{6}$/.test(String(r.ugRespCod || '')); });
      if (!okNC) probs.push('coluna da NOTA DE CRÉDITO (esperada em H)');
      if (!okData) probs.push('coluna da DATA (esperada em G)');
      if (!okND) probs.push('coluna da NATUREZA DE DESPESA (esperada em L)');
      if (!okUG) probs.push('coluna da UG RESPONSÁVEL (esperada em J)');
      if (probs.length) {
        out.push('⚠️ ATENÇÃO — LAYOUT DA BASE PODE TER MUDADO:\n  ' + probs.join('\n  ') +
                 '\n  Confira se o relatório do Tesouro ganhou/perdeu colunas e ajuste as' +
                 ' constantes CRE_* / EMP_* no início do script.');
      } else {
        out.push('LAYOUT DA BASE: colunas-chave conferem ✔');
      }
    } catch (e) { out.push('LAYOUT: não foi possível validar (' + e.message + ')'); }

    out.push('CRÉDITO início=linha ' + base.inicio + ' | registros=' + base.registros.length +
             ' | NCs sem número: ' + base.auditoria.semNumero +
             '\nLINHAS DESCARTADAS por não serem NOTA DE CRÉDITO: ' + base.auditoria.descartadasSemNC +
             (base.auditoria.descartadasSemNC > 0
                ? '  (empenhos/contratos/solicitações que vieram no relatório — o filtro do' +
                  ' Tesouro exigindo "NC" está ausente na origem)'
                : ''));
    out.push('RECEBIDO COMAE-EMAER (120115): ' + comae + ' = R$ ' + sComae.toFixed(2) +
             '\nRECEBIDO UNIDADES-EMAER: ' + outras + ' = R$ ' + sOutras.toFixed(2) +
             '\nTOTAL RECEBIDO: R$ ' + (sComae + sOutras).toFixed(2));
    out.push('DESCENTRALIZADO (par NC: sai 120115 + entra em outra UG): ' + desc + ' = R$ ' + sDesc.toFixed(2));

    // conferência por operação de exceção (comparar com o Power BI)
    const alvos = [
      { nome: 'CATRIMANI (esperado 49.824.100,68)', re: RE_OP_CATRIMANI },
      { nome: 'GOTA (esperado 2.526.137,68 líq.)', re: RE_OP_GOTA },
      { nome: 'TOTEQ (esperado 162.453,50 líq.)',  re: RE_OP_TOTEQ },
      { nome: 'COOPERACION (esperado 1.669.971,00)', re: RE_OP_COOPERACION },
      { nome: 'COMAEX (esperado 615.000,00)',       re: RE_OP_COMAEX },
      { nome: 'HEMATITA (esperado 644.109,64)',     re: RE_OP_HEMATITA }
    ];
    let linhasAlvo = '';
    alvos.forEach(function (a) {
      let s = 0, n = 0;
      base.registros.forEach(function (r) {
        if (a.re.test(normalizar_(r.operacao)) && r.ugRespCod === UG_COMAE && ehRec(r)) { n++; s += r.sinal; }
      });
      linhasAlvo += '\n  ' + a.nome + ': ' + n + ' linhas = R$ ' + s.toFixed(2);
    });
    out.push('CONFERÊNCIA RECEBIDO COMAE por operação:' + linhasAlvo);

    // Disponível por ND = LÍQUIDO do COMAE na ND (sem subtrair o empenhado).
    // O empenho é uma SAÍDA do disponível e já está registrado como movimento na base
    // de crédito — ou seja, já está dentro do líquido. Subtrair o empenhado de novo
    // descontava o mesmo valor duas vezes e produzia disponível NEGATIVO.
    try {
      const empAll = lerEmpenhos_().registros;
      // Granularidade correta: OPERAÇÃO × ND × UG EXECUTORA. Os empenhos do COMAE se
      // espalham por várias UGs executoras; comparar só por ND mistura UGs diferentes
      // dos dois lados e gera divergência falsa.
      const liq = {};    // chave -> líquido do COMAE no crédito
      base.registros.forEach(function (r) {
        if (r.ugRespCod !== UG_COMAE) return;
        if (extrairAno_(r.data) !== ANO_EXERCICIO) return;
        const k = r.operacao + '|' + r.ndCod + '|' + r.ugExecCod;
        liq[k] = (liq[k] || 0) + r.sinal;
      });
      const empc = {};   // chave -> empenhado e disponível reais no COMAE
      empAll.forEach(function (d) {
        if (d.ugRespCod !== UG_COMAE) return;
        const k = d.operacao + '|' + d.ndCod + '|' + d.ugExecCod;
        if (!empc[k]) empc[k] = { emp: 0, disp: 0 };
        empc[k].emp += d.aLiq + d.emLiq + d.liqP + d.pgs;
        empc[k].disp += d.disp;
      });
      let txt = '', divergentes = 0, conferem = 0;
      Object.keys(empc).sort().forEach(function (k) {
        const calc = (liq[k] || 0);          // líquido do COMAE = disponível
        const real = empc[k].disp;
        const dif = calc - real;
        if (Math.abs(dif) > 0.01) {
          divergentes++;
          txt += '\n  ' + k + ': calc ' + calc.toFixed(2) + ' | real ' + real.toFixed(2) +
                 ' | dif ' + dif.toFixed(2);
        } else conferem++;
      });
      out.push('DISPONÍVEL por OPERAÇÃO × ND × UG EXEC (líquido do COMAE): ' +
               (divergentes === 0 ? conferem + ' combinações, todas conferem ✔'
                                  : divergentes + ' divergências:' + txt));
    } catch (e) {
      out.push('DISPONÍVEL POR ND: não foi possível conferir (' + e.message + ')');
    }
  }

  const e = ss.getSheetByName(ABA_DADOS_EMP);
  if (e) {
    const emp = lerEmpenhos_();
    const porOp = {};
    emp.registros.forEach(function (r) { porOp[r.operacao] = (porOp[r.operacao] || 0) + r.total; });
    let linhasOps = '';
    Object.keys(porOp).sort().forEach(function (k) { linhasOps += '\n  ' + k + ': R$ ' + porOp[k].toFixed(2); });
    out.push('TOTAL empenhos por operação:' + linhasOps);
  }
  out.forEach(function (t) { Logger.log(t); });
  SpreadsheetApp.getUi().alert('Diagnóstico', out.join('\n\n'), SpreadsheetApp.getUi().ButtonSet.OK);
}

// ═══ AUXILIARES ═════════════════════════════════════════════════════════
function contarDistintos_(lista, campo) {
  const st = {};
  lista.forEach(function (r) { st[r[campo]] = 1; });
  return Object.keys(st).length;
}

function preencher_(v, n) {
  const a = [];
  for (let i = 0; i < n; i++) a.push(v);
  return a;
}

function desenharCards_(aba, cards) {
  cards.forEach(function (c) {
    const rotulo = aba.getRange(4, c.col, 1, c.span);
    if (c.span > 1) rotulo.merge();
    rotulo.setBackground(c.c).setValue(c.t)
      .setFontColor('#FFFFFF').setFontSize(9).setFontWeight('bold')
      .setHorizontalAlignment('center').setVerticalAlignment('middle')
      .setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
    const valor = aba.getRange(5, c.col, 1, c.span);
    if (c.span > 1) valor.merge();
    valor.setBackground(c.f).setValue(c.v)
      .setNumberFormat(c.m ? 'R$ #,##0.00' : '#,##0')
      .setFontColor(c.c).setFontSize(13).setFontWeight('bold')
      .setHorizontalAlignment('center').setVerticalAlignment('middle');
    aba.getRange(4, c.col, 2, c.span)
      .setBorder(true, true, true, true, false, false, COR_BORDA, SpreadsheetApp.BorderStyle.SOLID);
  });
  aba.setRowHeight(4, 24).setRowHeight(5, 36);
}

// Valor com suporte a parênteses contábeis: "(64.597,93)" = negativo
function parseValor_(v) {
  if (typeof v === 'number') return v;
  if (v === '' || v === null || v === undefined) return 0;
  let s = String(v).trim();
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.replace(/[()]/g, ''); }
  if (s.indexOf('-') !== -1) neg = true;
  s = s.replace(/R\$/gi, '').replace(/\s/g, '').replace(/\./g, '').replace(',', '.').replace(/-/g, '');
  const n = parseFloat(s);
  if (isNaN(n)) return 0;
  return neg ? -Math.abs(n) : n;
}

function parseData_(d) {
  if (d instanceof Date) return d.getTime();
  const m = String(d).match(/(\d{2})\/(\d{2})\/(\d{4})/);
  return m ? new Date(m[3], m[2] - 1, m[1]).getTime() : 0;
}

// Ano da emissão (string). Vazio/ilegível → 'S/ ANO'.
function extrairAno_(d) {
  if (d instanceof Date) return String(d.getFullYear());
  const m = String(d).match(/\/(\d{4})\b/) || String(d).match(/\b(20\d{2})\b/);
  return m ? m[1] : 'S/ ANO';
}