// Visão das unidades por operação (Operações, Execução e Gráficos), em função pura.
// Sem dependências de runtime: é testada direto pelo Node (tests/visaoUnidades.test.mjs).

import type { MovUnidade, VisaoUnidades } from '../components/Conciliacao';

const UG_COMAE = '120115';
const UGS_DIRETORIA = new Set(['120002', '121002']);
const UG_EME = '160087'; // Estado-Maior do Exército (destaques à FAB)

// UGs do circuito de câmbio: o CELOG devolve o crédito ("RMJ ATD PED …/DIRMAB") para o
// fechamento de câmbio e ele reaparece numa comissão no exterior ("RMJ …").
const UG_CELOG = '120071';
const UGS_COMISSAO_EXTERIOR = new Set(['120090', '120091']); // Washington, Europa

/** Órgãos de fora da FAB que pagam operações pela DIREF (UGR da perna da DIREF). */
const PAGADORES: Record<string, string> = {
  '530012': 'Defesa Civil (SEDEC)',
  '110407': 'Ministério da Defesa',
  '70026': 'TSE',
};

export type PernaCredito = {
  operacao: string; nc: string; data: string; valor: number | string; ug_resp_cod: string; ug_resp_nome?: string | null;
  nd_cod?: string | null;
  ug_exec_cod: string; ug_exec_nome: string; tipo_calculado: string; descricao: string;
  origem_cod: string; origem_nome: string;
};

/**
 * Perna da DIREF com UGR de fora da Aeronáutica: é o órgão que paga a operação guardando o crédito
 * na DIREF até repassar. Não é unidade: o que ela recebe de fora ainda não chegou a nenhuma OM.
 */
export function ehFonteExterna(p: Pick<PernaCredito, 'ug_exec_cod' | 'ug_exec_nome' | 'ug_resp_cod'>): boolean {
  const diretoria = UGS_DIRETORIA.has(String(p.ug_exec_cod)) || /DIRETORIA DE ECON/i.test(p.ug_exec_nome ?? '');
  return diretoria && !/^12\d{4}$/.test(String(p.ug_resp_cod));
}

/** Quem pediu/mandou o crédito: órgão do "PEDIDO NR …/ÓRGÃO/AAAA" ou, sem pedido, a UG de origem. */
export function origemCredito(p: { descricao: string; origem_cod: string; origem_nome: string }): string {
  const org = p.descricao.match(/PEDIDO NR\s*\d+\s*\/\s*([A-Z0-9-]+)\s*\//)?.[1];
  if (org) return org;
  if (p.origem_cod === UG_EME) return 'Exército (destaque)';
  if (p.origem_cod === '120002') return 'DIRAD';
  if (p.origem_cod === '121002') return 'DIRAD – Fundo Aeronáutico';
  return (p.origem_nome || p.origem_cod || 'origem não identificada').trim();
}

/**
 * Origem do crédito que a DIREF repassou à OM em nome de um órgão de fora (perna `repasse`): quem pôs esse
 * crédito na DIREF (ex.: "Exército (destaque)"), achado pela UGR do órgão — de preferência o mesmo valor,
 * depois a mesma ND, depois a maior entrada. Sem entrada na base, o nome do órgão.
 */
function origemPagador(repasse: PernaCredito, entradasExternas: PernaCredito[]): string {
  const ugr = String(repasse.ug_resp_cod);
  const doOrgao = entradasExternas.filter(e => String(e.ug_resp_cod) === ugr);
  const valor = Math.abs(Number(repasse.valor));
  const fonte = doOrgao.find(e => Math.abs(Number(e.valor) - valor) < 0.005)
    ?? doOrgao.filter(e => e.nd_cod === repasse.nd_cod).sort((a, b) => Number(b.valor) - Number(a.valor))[0]
    ?? doOrgao.sort((a, b) => Number(b.valor) - Number(a.valor))[0];
  if (fonte) return origemCredito(fonte);
  return PAGADORES[ugr] ?? (repasse.ug_resp_nome || ugr).trim();
}

/**
 * Para cada NC: movimentação = (soma das pernas fora do COMAE) − (o que o COMAE descentralizou
 * ou recebeu de volta nessa NC). O que sobra é o que as unidades movimentaram por conta própria
 * depois de receber (remanejamentos, câmbio, correções de UGR) ou recebidas direto, sem o COMAE.
 *
 * Recebido pelas unidades (= descentralizado) + Σ movimentações = crédito atual (bate com a Execução).
 *
 * A perna da DIREF de um órgão de fora (ehFonteExterna) não conta como unidade: o crédito que ele manda
 * entra quando chega à OM (com o órgão como origem), e o que ele repassa ao COMAE não vira "direto às OM".
 */
export function calcularVisaoUnidades(pernas: PernaCredito[]): Map<string, VisaoUnidades> {
  const map = new Map<string, VisaoUnidades>();
  const porOpNc = new Map<string, Map<string, PernaCredito[]>>();
  for (const p of pernas) {
    const ncs = porOpNc.get(p.operacao) ?? new Map<string, PernaCredito[]>();
    const ls = ncs.get(p.nc) ?? [];
    ls.push(p);
    ncs.set(p.nc, ls);
    porOpNc.set(p.operacao, ncs);
  }

  const r2 = (v: number) => Math.round(v * 100) / 100;
  for (const [operacao, ncs] of porOpNc) {
    let atual = 0;
    const itens: MovUnidade[] = [];
    // crédito que órgãos de fora puseram na DIREF (a origem dos repasses dela às OM)
    const entradasExternas = [...ncs.values()].flat()
      .filter(p => ehFonteExterna(p) && Number(p.valor) > 0 && !UGS_DIRETORIA.has(String(p.origem_cod)));
    for (const [nc, ls] of ncs) {
      const unid  = ls.filter(p => p.ug_resp_cod !== UG_COMAE && !ehFonteExterna(p));
      const somaUnid = unid.reduce((s, p) => s + Number(p.valor), 0);
      const viaComae = -ls
        .filter(p => p.ug_resp_cod === UG_COMAE && (p.tipo_calculado === 'DESCENTRALIZADO' || p.tipo_calculado === 'DEVOLUCAO'))
        .reduce((s, p) => s + Number(p.valor), 0);
      atual += somaUnid;
      const valor = r2(somaUnid - viaComae);
      if (Math.abs(valor) < 0.01 || unid.length === 0) continue;

      const ref = unid.reduce((a, p) => (Math.abs(Number(p.valor)) > Math.abs(Number(a.valor)) ? p : a));
      // a DIREF só repassou o crédito de um órgão de fora: a origem é o órgão, não a DIRAD
      const pagador = UGS_DIRETORIA.has(String(ref.origem_cod)) ? ls.find(ehFonteExterna) : undefined;
      const cambio =
        (valor < 0 && unid.some(p => p.ug_exec_cod === UG_CELOG && /RMJ/.test(p.descricao) && /DIRMAB/.test(p.descricao))) ||
        (valor > 0 && unid.some(p => UGS_COMISSAO_EXTERIOR.has(p.ug_exec_cod) && /RMJ/.test(p.descricao)));
      itens.push({
        nc, valor, data: ref.data, ug: ref.ug_exec_nome, descricao: ref.descricao,
        tipo: cambio ? 'cambio' : valor > 0 ? 'entrada' : 'saida',
        origem: pagador ? origemPagador(pagador, entradasExternas) : origemCredito(ref),
      });
    }
    itens.sort((a, b) => Math.abs(b.valor) - Math.abs(a.valor));
    map.set(operacao, { atual: r2(atual), itens });
  }
  return map;
}
