/**
 * Aba CREDITO_COMAE (relatório do Tesouro Gerencial, todos os exercícios) e o Comparativo do
 * crédito que o COMAE descentralizou para o CELOG e a DIRMAB (combustível e manutenção de aeronaves).
 *
 * O relatório vem agrupado: célula em branco = mesmo valor da linha de cima (colunas A–Q).
 */

// Com a extensão .ts, para os testes do Node lerem este arquivo direto (npm test).
import { parseData, parseValor, normalizaNd, normalizaUg } from './engine/normalizar.ts';
import { chegadasDoRelatorio, classificarPassagens, componenteDe, pistaDaDescricao, type Componente } from './componenteClhv.ts';

// ── Leitura da aba ────────────────────────────────────────────────────────────

export type LinhaComae = {
  ano: number | null;
  acao_cod: string; acao_nome: string;
  pi_cod: string; pi_nome: string;
  ug_exec_cod: string; ug_exec_nome: string;
  data: string | null;
  documento: string; nc: string | null;
  descricao: string;
  ug_resp_cod: string; ug_resp_nome: string;
  nd_cod: string; nd_nome: string;
  favorecido_cod: string; favorecido_nome: string;
  origem_cod: string; origem_nome: string;
  valor: number;
};

const COLS_AGRUPADAS = 17; // A..Q repetem; R (valor) não

/** Converte as linhas da aba (valores exibidos) em movimentos, preenchendo os agrupamentos. */
export function lerCreditoComae(linhas: unknown[][]): LinhaComae[] {
  const inicio = linhas.findIndex(l => String(l?.[0] ?? '').trim() === 'Ação Governo');
  const dados = inicio >= 0 ? linhas.slice(inicio + 1) : linhas;

  const anterior: string[] = [];
  const out: LinhaComae[] = [];
  for (const bruta of dados) {
    const r: string[] = [];
    for (let c = 0; c < 18; c++) {
      const v = String(bruta?.[c] ?? '').trim();
      r[c] = c < COLS_AGRUPADAS && v === '' ? (anterior[c] ?? '') : v;
    }
    for (let c = 0; c < COLS_AGRUPADAS; c++) anterior[c] = r[c];

    const valor = parseValor(r[17]);
    if (!valor) continue;

    const nc = r[7].match(/(\d{4}NC\d+)$/)?.[1] ?? null;
    const data = parseData(r[6]) || null;
    const ano = Number(nc?.slice(0, 4) ?? data?.slice(0, 4)) || null;

    out.push({
      ano,
      acao_cod: r[0], acao_nome: r[1],
      pi_cod: r[2], pi_nome: r[3],
      ug_exec_cod: normalizaUg(r[4]), ug_exec_nome: r[5],
      data, documento: r[7], nc,
      descricao: r[8],
      ug_resp_cod: normalizaUg(r[9]), ug_resp_nome: r[10],
      nd_cod: normalizaNd(r[11]), nd_nome: r[12],
      favorecido_cod: normalizaUg(r[13]), favorecido_nome: r[14],
      origem_cod: normalizaUg(r[15]), origem_nome: r[16],
      valor: Math.round(valor * 100) / 100,
    });
  }
  return out;
}

// ── Comparativo: COMAE → CELOG / DIRMAB ───────────────────────────────────────

const UG_COMAE = '120115';
/** UG responsável de destino → recebedor (combustível fica com o CELOG; manutenção, com a DIRMAB). */
export const RECEBEDORES: Record<string, 'CELOG' | 'DIRMAB'> = { '120071': 'CELOG', '120038': 'DIRMAB' };
export const NDS_COMPARATIVO = ['339030', '339039'] as const;

/**
 * Por ND e recebedor (celog30…dirmab39), por componente do CLHV (comb, sup, mnt; out = misto ou sem
 * identificação) e por origem (comae = descentralizado pelo COMAE; emaer = direto do EMAER). As três
 * divisões somam o mesmo total.
 */
export type Valores = {
  celog30: number; celog39: number; dirmab30: number; dirmab39: number;
  comb: number; sup: number; mnt: number; out: number;
  comae: number; emaer: number;
};

/**
 * Uma descentralização do COMAE para CELOG/DIRMAB (valor +) ou devolução deles ao COMAE (−); com
 * `via: 'EMAER'`, crédito que o EMAER mandou direto ao CELOG/DIRMAB numa operação do COMAE.
 */
export type ItemComparativo = {
  ano: number; op: string; pi: string; nc: string | null; data: string | null; nd: string;
  recebedor: 'CELOG' | 'DIRMAB'; valor: number; descricao: string;
  via?: 'COMAE' | 'EMAER';
  /** Componente do CLHV (aplicarComponentes); sem ele, conta como sem identificação. */
  componente?: Componente;
  /** Nota da DIREF ao CELOG que levou esse crédito, quando achada (e a ND dela). */
  chegadaNc?: string | null; chegadaNd?: string | null;
};
export type NcComparativo = Omit<ItemComparativo, 'op' | 'pi'> & {
  /** Órgão do "PEDIDO NR …/ÓRGÃO/AAAA" citado no documento (COMAE, EMAER-5SC2, COMPREP…). */
  pedido: string;
};
export type LinhaComparativo = {
  chave: string;
  operacao: string;
  pi: string;
  porAno: Record<number, Valores>;
  ncs: NcComparativo[];
};
export type ComparativoDados = { anos: number[]; linhas: LinhaComparativo[] };

const zero = (): Valores => ({ celog30: 0, celog39: 0, dirmab30: 0, dirmab39: 0, comb: 0, sup: 0, mnt: 0, out: 0, comae: 0, emaer: 0 });
const CAMPO_COMPONENTE: Record<Componente, 'comb' | 'sup' | 'mnt' | 'out'> = {
  combustivel: 'comb', suprimento: 'sup', manutencao: 'mnt', misto: 'out', sem: 'out',
};
export const totalValores = (v: Valores | undefined) => (v ? v.celog30 + v.celog39 + v.dirmab30 + v.dirmab39 : 0);

export function origemPedido(descricao: string): string {
  const org = descricao.match(/PEDIDO\s*N[RºO°.]*\s*\d+\s*\/\s*([A-Z0-9-]+)/i)?.[1]
    ?? descricao.match(/\d+\s*\/\s*(DIRMAB|COMAE|COMGAP|COMPREP|CELOG|EMAER[-A-Z0-9]*)\s*\/\s*\d{4}/i)?.[1];
  return org ? org.toUpperCase() : 'sem pedido';
}

/**
 * O PI "Destaques" (D0000010000) é genérico. Nas ações de operação (20X7, 219C, 4269) continua com o
 * nome do PI; nas demais, o evento vem da descrição da nota, como no Leitor.gs da planilha (Semana da
 * Pátria e Calha Norte dividem a ação 2000). Sem evento reconhecido, "DESTAQUES".
 */
const ACOES_OPERACAO_DESTAQUES = ['20X7', '219C', '4269'];
const EVENTOS_DESTAQUES: [string, RegExp][] = [
  ['SEMANA DA PATRIA', /SEMANA DA PATRIA/],
  ['CALHA NORTE', /CALH[AO] NORTE/],
  ['APOIO MS NA TIY', /\bTIY\b|MINISTERIO DA SAUDE/],
  ['OPERACAO ATLAS', /\bOP(ERACAO|\.)? ATLAS\b/],
  // 2025: apoio aéreo à diligência externa da Comissão de Serviços de Infraestrutura do Senado (pedido 12196/EMAER)
  ['APOIO A COMISSAO DE INFRAESTRUTURA DO SENADO', /COMISSAO DE (SERVICOS|SVC)/],
];
/**
 * PIs com nome que não diz a missão ("ESTADO DE SAO PAULO.", "ADMINISTRACAO DA UNIDADE"…): o nome da
 * missão do COMAE naquele ano, tirado das notas.
 */
const MISSAO_DO_PI: Record<string, Record<number, string>> = {
  SP0000HSOU0: { 2025: 'APOIO A DEFESA CIVIL DE SAO PAULO' },      // ressarcimento à Defesa Civil de SP, mar/2025
  '000501D2025': { 2025: 'OPERACAO AOE - APOIO A AEB' },          // apoio à Agência Espacial Brasileira, jul/2025
  TA000045SDR: { 2025: 'APOIO AEREO AO MIDR' },                     // plano de trabalho com o Ministério da Integração, ago/2025
};
/** Nome do PI da Operação BRICS em 2025: o crédito dela no PI genérico "OPERACOES" junta-se a ele. */
const NOME_BRICS_2025 = 'LIDERES DO BRICS 2025 REF 2025NC001210';

export function nomeOperacao(piCod: string, acaoCod: string, piNome: string, descricao = '', ano: number | null = null): string {
  // Ação 20YJ: só o TED da Operação Gota, inclusive a parte remanejada para o PI 00000CAMBIO
  if (acaoCod === '20YJ') return 'OPERACAO GOTA';
  // PI genérico "OPERACOES" de 2025: a ação 21I2 é o transporte dos brasileiros deportados dos EUA; as
  // demais (2000, 2048 e 2868, o "detalhamento SIOP 542225") são da Operação BRICS.
  if (piCod === 'CE0101OPERS' && ano === 2025) {
    return acaoCod === '21I2' || normDesc(descricao).includes('DEPORTADOS') ? 'APOIO A DEPORTADOS DOS EUA' : NOME_BRICS_2025;
  }
  // PI AM0000HSOU0 ("ESTADO DO AMAZONAS."): em 2025 foi a Op Amanaci (estiagem); em 2026, o MAFFS.
  if (piCod === 'AM0000HSOU0' && ano === 2025) return 'OP AMANACI';
  const missao = ano !== null ? MISSAO_DO_PI[piCod]?.[ano] : undefined;
  if (missao) return missao;
  if (piCod !== 'D0000010000' || ACOES_OPERACAO_DESTAQUES.includes(acaoCod)) return piNome;
  const d = normDesc(descricao);
  return EVENTOS_DESTAQUES.find(([, re]) => re.test(d))?.[0] ?? 'DESTAQUES';
}

/**
 * Mesma operação com outro nome, numa linha só: a Ágata Amazônia de 2025 é a Ocidental de 2026 (conforme o
 * COMAE); o Programa Calha Norte vem pelo PI D0000100000 e pelo evento CALHA NORTE do PI de destaques.
 */
const MESMA_OPERACAO: Record<string, string> = {
  'AGATA AMAZONIA': 'AGATA AMAZONIA OCIDENTAL',
  'PROGRAMA CALHA NORTE': 'CALHA NORTE',
  'PROGRAMA CALHA NORTE.': 'CALHA NORTE',
};

/** "OP CATRIMANI II" (2025) e "OP CATRIMANI II" (2026) → "CATRIMANI II": sem prefixo, ano e acento. */
export function nomeCanonico(nome: string): string {
  const c = nome
    .normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()
    .replace(/\s+-\s+A CARGO D[OA] .*$/, '')
    .replace(/^(OPERACAO|OP\.?)\s+/, '')
    .replace(/\b20\d{2}\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return MESMA_OPERACAO[c] ?? c;
}

const normDesc = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();

/**
 * COMAE → CELOG/DIRMAB a partir do relatório (anos que não estão na base do Painel COMAE).
 *
 * Em 2026 a passagem é uma NC (UGR COMAE de um lado, UGR CELOG/DIRMAB do outro). Em 2025 era uma
 * troca de UGR dentro da DIRAD, num documento SEM NC ("-9"): as duas pernas têm a mesma data, UG,
 * ND e descrição. Por isso o documento é a NC ou, sem ela, data + UG + ND + descrição.
 * Mesmas exclusões do painel: correção de UGR não é descentralização; "anulação para
 * descentralização" não é devolução.
 */
export function descentralizacoesDoRelatorio(linhas: LinhaComae[], anos: Set<number>): ItemComparativo[] {
  const grupos = new Map<string, LinhaComae[]>();
  for (const l of linhas) {
    if (!l.ano || !anos.has(l.ano) || !l.valor) continue;
    const doc = l.nc ? `NC|${l.nc}` : `DOC|${l.data}|${l.ug_exec_cod}|${l.nd_cod}|${normDesc(l.descricao)}`;
    const k = `${doc}|${l.pi_cod}`;
    const g = grupos.get(k) ?? [];
    g.push(l);
    grupos.set(k, g);
  }

  const out: ItemComparativo[] = [];
  for (const ls of grupos.values()) {
    const comaeSai = ls.some(x => x.ug_resp_cod === UG_COMAE && x.valor < 0);
    const comaeRecebe = ls.some(x => x.ug_resp_cod === UG_COMAE && x.valor > 0);
    if (!comaeSai && !comaeRecebe) continue;
    for (const x of ls) {
      const recebedor = RECEBEDORES[x.ug_resp_cod];
      if (!recebedor || !(NDS_COMPARATIVO as readonly string[]).includes(x.nd_cod)) continue;
      const d = normDesc(x.descricao);
      if (d.includes('CORRECAO DE UGR')) continue;
      const desc = x.valor > 0 && comaeSai;
      const devol = x.valor < 0 && comaeRecebe && !d.includes('ANULACAO PARA DESCENTRALIZACAO');
      if (!desc && !devol) continue;
      out.push({
        ano: x.ano!, op: nomeOperacao(x.pi_cod, x.acao_cod, x.pi_nome, x.descricao, x.ano), pi: x.pi_cod, nc: x.nc, data: x.data,
        nd: x.nd_cod, recebedor, valor: x.valor, descricao: x.descricao, via: 'COMAE',
      });
    }
  }
  return out;
}

/** Chave de um documento no CELOG/DIRMAB, para não contar duas vezes a mesma perna. */
export const chaveDocumento = (nc: string | null, nd: string, recebedor: string, valor: number) =>
  `${nc ?? ''}|${nd}|${recebedor}|${valor.toFixed(2)}`;

const UGS_DIREF = new Set(['120002', '121002']);

/**
 * Crédito do CLHV que o EMAER mandou direto ao CELOG/DIRMAB (pedido "…/EMAER-5SC2/…"), sem passar pelo
 * COMAE, nas operações em que o COMAE atuou naquele ano (`opsDoComae`: "ano|nome canônico"). Ex.: MAFFS
 * 2026, em que o combustível foi do EMAER ao CELOG. Pega a perna da unidade (não a da DIREF); as pedidas
 * pelo próprio CELOG/DIRMAB, COMGAP ou COMPREP são remanejamentos e ficam de fora. `jaContados`: chaves
 * (chaveDocumento) dos itens que já entraram como passagem do COMAE.
 */
export function diretosDoEmaer(
  linhas: LinhaComae[], anos: Set<number>, opsDoComae: Set<string>, jaContados: Set<string> = new Set(),
): ItemComparativo[] {
  const out: ItemComparativo[] = [];
  for (const l of linhas) {
    const recebedor = RECEBEDORES[l.ug_resp_cod];
    if (!l.ano || !anos.has(l.ano) || !l.nc || !l.valor || !recebedor) continue;
    if (!(NDS_COMPARATIVO as readonly string[]).includes(l.nd_cod) || UGS_DIREF.has(l.ug_exec_cod)) continue;
    if (!origemPedido(l.descricao).startsWith('EMAER')) continue;
    const op = nomeOperacao(l.pi_cod, l.acao_cod, l.pi_nome, l.descricao, l.ano);
    if (!opsDoComae.has(`${l.ano}|${nomeCanonico(op)}`)) continue;
    if (jaContados.has(chaveDocumento(l.nc, l.nd_cod, recebedor, l.valor))) continue;
    out.push({
      ano: l.ano, op, pi: l.pi_cod, nc: l.nc, data: l.data, nd: l.nd_cod, recebedor, valor: l.valor,
      descricao: l.descricao, via: 'EMAER', componente: componenteDe(pistaDaDescricao(l.descricao), l.nd_cod),
    });
  }
  return out;
}

const UGR_DO_RECEBEDOR = Object.fromEntries(Object.entries(RECEBEDORES).map(([ugr, r]) => [r, ugr])) as Record<'CELOG' | 'DIRMAB', string>;

/**
 * Componente do CLHV (combustível, suprimento, manutenção) de cada item, pela nota da DIREF ao CELOG que
 * levou o crédito (ver componenteClhv). `relatorio`: linhas do CREDITO_COMAE com UGR CELOG/DIRMAB, de
 * todos os anos (as duas pernas das notas de chegada).
 */
export function aplicarComponentes(
  itens: ItemComparativo[], relatorio: LinhaComae[], piPorNome: Map<string, string> = new Map(),
): ItemComparativo[] {
  const chegadas = chegadasDoRelatorio(relatorio, Object.keys(RECEBEDORES),
    l => nomeCanonico(nomeOperacao(l.pi_cod, l.acao_cod, l.pi_nome, l.descricao, l.ano)));
  // O crédito direto do EMAER já é a própria nota de chegada: o componente vem da descrição dela
  const doComae = itens.filter(it => it.via !== 'EMAER');
  const cls = classificarPassagens(doComae.map((it) => {
    const chave = nomeCanonico(it.op);
    return {
      ano: it.ano, chave, pi: it.pi || piPorNome.get(chave) || '', ugr: UGR_DO_RECEBEDOR[it.recebedor],
      nd: it.nd, valor: it.valor, descricao: it.descricao,
    };
  }), chegadas);
  const porItem = new Map(doComae.map((it, i) => [it, cls[i]]));
  return itens.map((it) => {
    const c = porItem.get(it);
    return c ? { ...it, componente: c.componente, chegadaNc: c.chegada?.nc ?? null, chegadaNd: c.chegada?.nd ?? null } : it;
  });
}

/**
 * Junta os itens por operação e ano. A mesma operação muda de PI a cada ano (OCS8… em 2025,
 * OCS9… em 2026), então a junção é pelo nome. `piPorNome` (nome canônico → PI) completa o PI dos
 * itens que vêm do painel, que não trazem o código.
 */
export function calcularComparativo(itens: ItemComparativo[], piPorNome: Map<string, string> = new Map()): ComparativoDados {
  const map = new Map<string, LinhaComparativo & { nomes: Map<string, { n: number; ano: number }>; pis: Set<string> }>();
  const anos = new Set<number>();

  for (const it of itens) {
    const chave = nomeCanonico(it.op);
    const linha = map.get(chave) ?? {
      chave, operacao: it.op, pi: '', porAno: {} as Record<number, Valores>, ncs: [] as NcComparativo[],
      nomes: new Map<string, { n: number; ano: number }>(), pis: new Set<string>(),
    };
    const nome = linha.nomes.get(it.op) ?? { n: 0, ano: it.ano };
    nome.n += 1; nome.ano = Math.max(nome.ano, it.ano);
    linha.nomes.set(it.op, nome);
    const pi = it.pi || piPorNome.get(chave);
    if (pi) linha.pis.add(pi);

    anos.add(it.ano);
    const v = (linha.porAno[it.ano] ??= zero());
    const campo = `${it.recebedor === 'CELOG' ? 'celog' : 'dirmab'}${it.nd === '339030' ? '30' : '39'}` as keyof Valores;
    v[campo] = Math.round((v[campo] + it.valor) * 100) / 100;
    const comp = CAMPO_COMPONENTE[it.componente ?? 'sem'];
    v[comp] = Math.round((v[comp] + it.valor) * 100) / 100;
    const origem = it.via === 'EMAER' ? 'emaer' : 'comae';
    v[origem] = Math.round((v[origem] + it.valor) * 100) / 100;

    linha.ncs.push({
      ano: it.ano, data: it.data, nc: it.nc, nd: it.nd, recebedor: it.recebedor, valor: Math.round(it.valor * 100) / 100,
      descricao: it.descricao, pedido: origemPedido(it.descricao), via: it.via ?? 'COMAE',
      componente: it.componente ?? 'sem', chegadaNc: it.chegadaNc ?? null, chegadaNd: it.chegadaNd ?? null,
    });
    map.set(chave, linha);
  }

  const linhas: LinhaComparativo[] = [...map.values()].map(({ nomes, pis, ...l }) => ({
    ...l,
    // Nome usado no ano mais recente; no empate, o mais frequente
    operacao: [...nomes.entries()].sort((a, b) => b[1].ano - a[1].ano || b[1].n - a[1].n)[0][0],
    pi: [...pis].sort().join(' · '),
    ncs: l.ncs.sort((a, b) => (b.data ?? '').localeCompare(a.data ?? '')),
  }));
  const maiorTotal = (l: LinhaComparativo) => Math.max(...Object.values(l.porAno).map(totalValores), 0);
  linhas.sort((a, b) => maiorTotal(b) - maiorTotal(a));

  return { anos: [...anos].sort(), linhas };
}
