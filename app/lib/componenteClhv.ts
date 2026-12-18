// Componente do CLHV (custo logístico da hora de voo) de cada descentralização do COMAE ao CELOG/DIRMAB.
//
// A nota da passagem do COMAE (anulação no GAP-DF em 2026; troca de UGR na DIRAD em 2025) quase sempre diz
// só "MAT CONS" ou "SVC". Quem diz o componente é a nota seguinte, da DIREF ao CELOG: "COMBUST AVC",
// "CLHV (COMB)", "SUP/MANUT AVC", "CLHV (SUP/MN)". As duas são ligadas pelo valor (mesmo ano, operação e
// UGR de destino); sem ligação, vale a descrição da própria passagem.
//
// Sem dependências: é testado direto pelo Node (tests/componenteClhv.test.mjs).

export type Componente = 'combustivel' | 'suprimento' | 'manutencao' | 'misto' | 'sem';

export const ROTULO_COMPONENTE: Record<Componente, string> = {
  combustivel: 'Combustível',
  suprimento: 'Suprimento',
  manutencao: 'Manutenção',
  misto: 'Comb. + suprimento',
  sem: 'Sem identificação',
};

/** O que a descrição da nota diz do CLHV. */
export type Pista = 'COMB' | 'SUPMN' | 'AMBOS' | 'SERV' | null;

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ');
const RE_COMB = /COMBUST|\(COMB\b|\bQAV\b/;
const RE_SUPMN = /SUP\.?\s*\/\s*MANUT|SUP\s*\/\s*MN|SUPRIM|MANUT|\bMNT\b/;
const RE_SERV = /\bSVC\b|SERVICO|\bSERV\b/;

export function pistaDaDescricao(descricao: string | null | undefined): Pista {
  const t = norm(String(descricao ?? ''));
  const comb = RE_COMB.test(t), supmn = RE_SUPMN.test(t);
  if (comb && supmn) return 'AMBOS';
  if (comb) return 'COMB';
  if (supmn) return 'SUPMN';
  return RE_SERV.test(t) ? 'SERV' : null;
}

/** A descrição separa combustível de suprimento/manutenção; a ND separa suprimento (339030) de manutenção (339039). */
export function componenteDe(pista: Pista, nd: string): Componente {
  switch (pista) {
    case 'COMB': return 'combustivel';
    case 'SUPMN': return nd === '339030' ? 'suprimento' : 'manutencao';
    case 'SERV': return 'manutencao';
    case 'AMBOS': return 'misto';
    default: return 'sem';
  }
}

/** Nota de chegada: a DIREF tira o crédito da UGR do CELOG/DIRMAB (−) e ele entra na UG executora (+). */
export type Chegada = { nc: string; ano: number; chave: string; pi: string; ugr: string; nd: string; valor: number; descricao: string };

export type PernaRelatorio = {
  ano: number | null; nc: string | null; pi_cod: string; ug_exec_cod: string; ug_resp_cod: string;
  nd_cod: string; valor: number | string; descricao: string;
};

const UGS_DIRETORIA = new Set(['120002', '121002']);

/** Notas de chegada ao CELOG/DIRMAB (UGRs em `ugrs`) no relatório; `chave` dá o nome canônico da operação. */
export function chegadasDoRelatorio<L extends PernaRelatorio>(linhas: L[], ugrs: string[], chave: (l: L) => string): Chegada[] {
  const porNc = new Map<string, L[]>();
  for (const l of linhas) {
    if (!l.nc || !ugrs.includes(l.ug_resp_cod)) continue;
    const ls = porNc.get(l.nc) ?? [];
    ls.push(l);
    porNc.set(l.nc, ls);
  }
  const out: Chegada[] = [];
  for (const [nc, ls] of porNc) {
    for (const ugr of ugrs) {
      if (!ls.some(l => UGS_DIRETORIA.has(l.ug_exec_cod) && l.ug_resp_cod === ugr && Number(l.valor) < 0)) continue;
      for (const l of ls) {
        if (UGS_DIRETORIA.has(l.ug_exec_cod) || l.ug_resp_cod !== ugr || Number(l.valor) <= 0 || !l.ano) continue;
        out.push({ nc, ano: l.ano, chave: chave(l), pi: l.pi_cod, ugr, nd: l.nd_cod, valor: Number(l.valor), descricao: l.descricao });
      }
    }
  }
  return out;
}

export type PassagemComae = { ano: number; chave: string; pi: string; ugr: string; nd: string; valor: number; descricao: string };
export type Classificacao = { componente: Componente; chegada: Chegada | null };

/**
 * Componente de cada passagem do COMAE. Descentralização (+): procura a nota de chegada de mesmo valor
 * (mesmo ano, operação — pelo nome canônico ou pelo PI — e UGR), de preferência na mesma ND; cada
 * chegada serve uma passagem só. Vale a descrição da chegada e a ND dela (a ND pode mudar no caminho,
 * "troca de QDD"); sem chegada, ou se ela não diz nada, a descrição e a ND da própria passagem.
 */
export function classificarPassagens(passagens: PassagemComae[], chegadas: Chegada[]): Classificacao[] {
  const livres = new Set(chegadas);
  return passagens.map((p) => {
    let chegada: Chegada | null = null;
    if (p.valor > 0) {
      const cands = chegadas.filter(c => livres.has(c) && c.ano === p.ano && c.ugr === p.ugr
        && (c.chave === p.chave || (!!p.pi && c.pi === p.pi)) && Math.abs(c.valor - p.valor) < 0.005);
      chegada = cands.find(c => c.nd === p.nd) ?? cands[0] ?? null;
      if (chegada) livres.delete(chegada);
    }
    const pistaChegada = chegada ? pistaDaDescricao(chegada.descricao) : null;
    const componente = pistaChegada
      ? componenteDe(pistaChegada, chegada!.nd)
      : componenteDe(pistaDaDescricao(p.descricao), p.nd);
    return { componente, chegada };
  });
}
