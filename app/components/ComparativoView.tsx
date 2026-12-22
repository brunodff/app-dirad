import { Fragment, useMemo, useState } from 'react';
import { apelidoOperacao } from '~/lib/apelidoOperacao';
import { totalValores, type ComparativoDados, type LinhaComparativo, type Valores } from '~/lib/creditoComae';
import { ROTULO_COMPONENTE, type Componente } from '~/lib/componenteClhv';

// ── Formatação ────────────────────────────────────────────────────────────────

function brl(v: number): string {
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function compacto(v: number): string {
  const a = Math.abs(v), s = v < 0 ? '−' : '';
  if (a >= 1e6) return `${s}${(a / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} mi`;
  if (a >= 1e3) return `${s}${(a / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil`;
  return `${s}${a.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}`;
}

function variacao(antes: number, depois: number): { txt: string; cor: string } {
  if (Math.abs(antes) < 0.01 && Math.abs(depois) < 0.01) return { txt: '—', cor: '#6A7A8C' };
  if (Math.abs(antes) < 0.01) return { txt: 'novo', cor: '#5FA8E0' };
  const p = ((depois - antes) / Math.abs(antes)) * 100;
  return {
    txt: `${p > 0 ? '+' : ''}${p.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`,
    cor: p > 0 ? '#3FB07A' : p < 0 ? '#E06A6A' : '#8A97AC',
  };
}

function dataBr(iso: string | null): string {
  return iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '—';
}

// ── Visões ────────────────────────────────────────────────────────────────────

type Visao = 'componente' | 'nd' | 'recebedor' | 'origem';

const VISOES: Record<Visao, { rotulo: string; col: string[]; cor: string[]; f: (v: Valores) => number[] }> = {
  componente: {
    rotulo: 'Por componente (CLHV)',
    col: ['Combustível', 'Suprimento · material', 'Manutenção · serviço', 'Sem identificação'],
    cor: ['#F0A04B', '#D9C35B', '#8B9CF6', '#6B7A90'],
    f: v => [v.comb, v.sup, v.mnt, v.out],
  },
  nd: {
    rotulo: 'Por natureza',
    col: ['339030 · Material de consumo', '339039 · Serviços'],
    cor: ['#F0A04B', '#8B9CF6'],
    f: v => [v.celog30 + v.dirmab30, v.celog39 + v.dirmab39],
  },
  recebedor: {
    rotulo: 'Por recebedor',
    col: ['CELOG (UGR 120071)', 'DIRMAB (UGR 120038)'],
    cor: ['#25A3A3', '#C77DD6'],
    f: v => [v.celog30 + v.celog39, v.dirmab30 + v.dirmab39],
  },
  origem: {
    rotulo: 'Por origem',
    col: ['Pelo COMAE', 'Direto do EMAER'],
    cor: ['#5FA8E0', '#E0A35F'],
    f: v => [v.comae, v.emaer],
  },
};

const COR_COMPONENTE: Record<Componente, string> = {
  combustivel: '#F0A04B', suprimento: '#D9C35B', manutencao: '#8B9CF6', misto: '#B99A6B', sem: '#6B7A90',
};

const COR_ANT = '#6B7A90';
const COR_ATUAL = '#5FA8E0';

function somar(linhas: LinhaComparativo[], ano: number): Valores {
  const t: Valores = { celog30: 0, celog39: 0, dirmab30: 0, dirmab39: 0, comb: 0, sup: 0, mnt: 0, out: 0, comae: 0, emaer: 0 };
  for (const l of linhas) {
    const v = l.porAno[ano];
    if (!v) continue;
    for (const k of Object.keys(t) as (keyof Valores)[]) t[k] += v[k];
  }
  return t;
}

// ── Cards ─────────────────────────────────────────────────────────────────────

function Card({ titulo, antes, depois, anoAnt, anoAtual, destaque = false }: {
  titulo: string; antes: number; depois: number; anoAnt: number; anoAtual: number; destaque?: boolean;
}) {
  const v = variacao(antes, depois);
  return (
    <div className="rounded-xl p-4" style={{ background: destaque ? '#122440' : '#101C33', border: `1px solid ${destaque ? '#24406A' : '#1E3050'}` }}>
      <p className="text-[10px] uppercase tracking-wider text-slate-500 mb-2">{titulo}</p>
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div className="space-y-0.5 tabular-nums">
          <p className="text-[11px]" style={{ color: COR_ANT }}>{anoAnt} <span className="text-slate-300 font-semibold">{brl(antes)}</span></p>
          <p className="text-[11px]" style={{ color: COR_ATUAL }}>{anoAtual} <span className="text-white font-bold text-sm">{brl(depois)}</span></p>
        </div>
        <span className="text-sm font-bold tabular-nums" style={{ color: v.cor }}>{v.txt}</span>
      </div>
    </div>
  );
}

// ── Gráfico (barras horizontais, um par por operação) ────────────────────────

function Grafico({ linhas, anoAnt, anoAtual }: { linhas: LinhaComparativo[]; anoAnt: number; anoAtual: number }) {
  const max = Math.max(1, ...linhas.flatMap(l => [totalValores(l.porAno[anoAnt]), totalValores(l.porAno[anoAtual])]));
  const largura = (v: number) => `${Math.max(0, (v / max) * 100)}%`;
  return (
    <div className="space-y-3">
      {linhas.map(l => {
        const a = totalValores(l.porAno[anoAnt]), b = totalValores(l.porAno[anoAtual]);
        return (
          <div key={l.chave} className="grid gap-3 items-center" style={{ gridTemplateColumns: 'minmax(120px, 220px) 1fr' }}>
            <span className="text-[11px] text-slate-300 leading-tight truncate" title={`${l.operacao} · PI ${l.pi}`}>
              {apelidoOperacao(l.operacao)}
            </span>
            <div className="space-y-1">
              {([[anoAnt, a, COR_ANT], [anoAtual, b, COR_ATUAL]] as const).map(([ano, v, cor]) => (
                <div key={ano} className="flex items-center gap-2" title={`${ano}: ${brl(v)}`}>
                  <div className="flex-1 h-3 rounded-sm" style={{ background: '#0C1526' }}>
                    <div className="h-3 rounded-sm" style={{ width: largura(v), background: cor, minWidth: v > 0 ? 2 : 0 }} />
                  </div>
                  <span className="w-20 text-right text-[10px] tabular-nums" style={{ color: cor }}>{compacto(v)}</span>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── Tabela ────────────────────────────────────────────────────────────────────

function Celulas({ v, visao }: { v: Valores | undefined; visao: Visao }) {
  const cols = v ? VISOES[visao].f(v) : VISOES[visao].col.map(() => 0);
  return (
    <>
      {cols.map((c, i) => <td key={i} className="px-3 py-2 text-right tabular-nums text-slate-300">{brl(c)}</td>)}
      <td className="px-3 py-2 text-right tabular-nums text-white font-semibold" style={{ borderRight: '1px solid #1E3050' }}>
        {brl(cols.reduce((s, c) => s + c, 0))}
      </td>
    </>
  );
}

function DetalheNcs({ linha, anoAnt, anoAtual, colSpan }: { linha: LinhaComparativo; anoAnt: number; anoAtual: number; colSpan: number }) {
  const ncs = linha.ncs.filter(n => n.ano === anoAnt || n.ano === anoAtual);
  return (
    <tr>
      <td colSpan={colSpan} className="px-4 pb-3 pt-1" style={{ background: '#0C1526' }}>
        <p className="text-[10px] uppercase tracking-wider text-slate-500 mb-1.5">
          {ncs.length} documento{ncs.length === 1 ? '' : 's'}{linha.pi ? ` · PI ${linha.pi}` : ''}
        </p>
        <div className="max-h-72 overflow-y-auto">
          <table className="w-full text-[11px]">
            <tbody>
              {ncs.map((n, i) => (
                <tr key={n.nc + n.nd + n.recebedor + i} className="align-top" style={{ borderTop: '1px solid #16243A' }}>
                  <td className="py-1 pr-3 tabular-nums" style={{ color: n.ano === anoAtual ? COR_ATUAL : COR_ANT }}>{dataBr(n.data)}</td>
                  <td className="py-1 pr-3 font-mono text-slate-400" title={n.nc ? undefined : "Troca de UGR na DIRAD, em documento sem NC"}>{n.nc ?? "sem NC"}</td>
                  <td className="py-1 pr-3 font-mono text-slate-400">{n.nd}</td>
                  <td className="py-1 pr-3 text-slate-400">{n.recebedor}</td>
                  <td className="py-1 pr-3 whitespace-nowrap">
                    <ComponenteChip componente={n.componente ?? 'sem'} chegadaNc={n.chegadaNc ?? null} chegadaNd={n.chegadaNd ?? null} nd={n.nd} />
                  </td>
                  <td className="py-1 pr-3 text-slate-500 whitespace-nowrap" title="Órgão do pedido citado na NC">
                    {n.pedido}
                    {n.via === 'EMAER' && <span className="ml-1.5 px-1 rounded text-[9px]" style={{ color: '#E0A35F', border: '1px solid #E0A35F55' }} title="Crédito que o EMAER mandou direto, sem passar pelo COMAE">direto</span>}
                  </td>
                  <td className="py-1 pr-3 text-right tabular-nums whitespace-nowrap" style={{ color: n.valor < 0 ? '#E06A6A' : '#CBD5E1' }}>{brl(n.valor)}</td>
                  <td className="py-1 text-slate-500 truncate max-w-[520px]" title={n.descricao}>{n.descricao}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </td>
    </tr>
  );
}

/** Componente do CLHV do documento e a nota da DIREF ao CELOG que o definiu (com a ND de chegada, se mudou). */
function ComponenteChip({ componente, chegadaNc, chegadaNd, nd }: {
  componente: Componente; chegadaNc: string | null; chegadaNd: string | null; nd: string;
}) {
  const cor = COR_COMPONENTE[componente];
  const trocouNd = chegadaNd && chegadaNd !== nd;
  const dica = chegadaNc
    ? `Pela nota de chegada ao CELOG ${chegadaNc}${trocouNd ? ` (chegou em ${chegadaNd}: troca de ND no caminho)` : ''}`
    : componente === 'sem' ? 'A descrição não diz o componente e não há nota de chegada de mesmo valor'
    : 'Pela descrição deste documento (sem nota de chegada de mesmo valor)';
  return (
    <span title={dica} className="inline-flex items-center gap-1">
      <span className="px-1.5 py-0.5 rounded text-[10px] font-medium" style={{ color: cor, background: `${cor}1F`, border: `1px solid ${cor}55` }}>
        {ROTULO_COMPONENTE[componente]}
      </span>
      {chegadaNc && <span className="font-mono text-[10px] text-slate-600">→ {chegadaNc.slice(4)}{trocouNd ? ` · ${chegadaNd}` : ''}</span>}
    </span>
  );
}

// ── View ──────────────────────────────────────────────────────────────────────

export function ComparativoView({ dados }: { dados: ComparativoDados | null }) {
  const [visao, setVisao] = useState<Visao>('componente');
  const [aberta, setAberta] = useState<string | null>(null);

  const anoAtual = dados?.anos.at(-1) ?? new Date().getFullYear();
  const anoAnt = anoAtual - 1;
  const linhas = useMemo(
    () => (dados?.linhas ?? []).filter(l => totalValores(l.porAno[anoAnt]) !== 0 || totalValores(l.porAno[anoAtual]) !== 0),
    [dados, anoAnt, anoAtual],
  );
  const tAnt = somar(linhas, anoAnt), tAtual = somar(linhas, anoAtual);
  const cfg = VISOES[visao];
  const colsAnt = cfg.f(tAnt), colsAtual = cfg.f(tAtual);
  const totAnt = colsAnt.reduce((s, c) => s + c, 0), totAtual = colsAtual.reduce((s, c) => s + c, 0);

  if (!dados || dados.anos.length === 0) {
    return (
      <div className="p-8">
        <h2 className="text-sm font-bold text-white mb-2">Comparativo</h2>
        <p className="text-sm text-slate-400 max-w-xl">
          Ainda não há dados da aba CREDITO_COMAE no app. Eles chegam pelo envio <code className="text-slate-300">pushCreditoComae()</code> do
          Apps Script da planilha.
        </p>
      </div>
    );
  }

  const COLS = 1 + 2 * (cfg.col.length + 1) + 2;
  return (
    <div>
      <div className="px-5 py-4 border-b flex items-center justify-between gap-4 flex-wrap" style={{ background: '#080F1F', borderColor: '#1E3050' }}>
        <div>
          <h2 className="text-sm font-bold text-white mb-0.5">Comparativo {anoAnt} × {anoAtual}</h2>
          <p className="text-[10px] text-slate-500">
            Crédito do CLHV que chegou ao CELOG (UGR 120071) e à DIRMAB (UGR 120038) nas operações do COMAE, em 339030 e 339039:
            descentralizado pelo COMAE ou mandado direto pelo EMAER
          </p>
        </div>
        <div className="flex rounded-lg overflow-hidden" style={{ border: '1px solid #1E3050' }}>
          {(Object.keys(VISOES) as Visao[]).map(v => (
            <button
              key={v}
              type="button"
              onClick={() => setVisao(v)}
              className="px-4 py-2 text-xs font-medium transition-colors cursor-pointer"
              style={{ background: visao === v ? '#1E3050' : 'transparent', color: visao === v ? '#EAF1FB' : '#8A97AC' }}
            >
              {VISOES[v].rotulo}
            </button>
          ))}
        </div>
      </div>

      {/* Resumo */}
      <div className="grid gap-3 px-5 py-4 border-b" style={{ borderColor: '#1E3050', background: '#080F1F', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))' }}>
        <Card destaque titulo="Total — todas as operações" antes={totAnt} depois={totAtual} anoAnt={anoAnt} anoAtual={anoAtual} />
        {cfg.col.map((titulo, i) => (
          <Card key={titulo} titulo={titulo} antes={colsAnt[i]} depois={colsAtual[i]} anoAnt={anoAnt} anoAtual={anoAtual} />
        ))}
      </div>

      <div className="p-5 space-y-5">
        {/* Gráfico */}
        <section className="rounded-2xl p-5" style={{ background: '#101C33', border: '1px solid #1E3050' }}>
          <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
            <h3 className="text-xs font-semibold text-white uppercase tracking-wider">Total por operação</h3>
            <div className="flex gap-4 text-[11px] text-slate-300">
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: COR_ANT }} />{anoAnt}</span>
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: COR_ATUAL }} />{anoAtual}</span>
            </div>
          </div>
          <Grafico linhas={linhas} anoAnt={anoAnt} anoAtual={anoAtual} />
        </section>

        {/* Tabela */}
        <section className="rounded-2xl overflow-hidden" style={{ background: '#101C33', border: '1px solid #1E3050' }}>
          <div className="overflow-x-auto">
            <table className="w-full text-xs" style={{ minWidth: cfg.col.length > 2 ? 1500 : 1100 }}>
              <thead>
                <tr style={{ background: '#080F1F' }}>
                  <th rowSpan={2} className="px-3 py-2 text-left text-[10px] text-slate-500 font-medium" style={{ borderRight: '1px solid #1E3050' }}>Operação</th>
                  <th colSpan={cfg.col.length + 1} className="px-3 pt-2 text-center text-[11px] font-semibold" style={{ color: COR_ANT, borderRight: '1px solid #1E3050' }}>{anoAnt}</th>
                  <th colSpan={cfg.col.length + 1} className="px-3 pt-2 text-center text-[11px] font-semibold" style={{ color: COR_ATUAL, borderRight: '1px solid #1E3050' }}>{anoAtual}</th>
                  <th colSpan={2} className="px-3 pt-2 text-center text-[11px] font-semibold text-slate-400">Variação</th>
                </tr>
                <tr style={{ background: '#080F1F', borderBottom: '1px solid #1E3050' }}>
                  {[0, 1].map(i => (
                    <Fragment key={i}>
                      {cfg.col.map((c, j) => (
                        <th key={c} className="px-3 pb-2 text-right text-[10px] font-medium" style={{ color: cfg.cor[j] }}>{c}</th>
                      ))}
                      <th className="px-3 pb-2 text-right text-[10px] text-slate-400 font-medium" style={{ borderRight: '1px solid #1E3050' }}>Total</th>
                    </Fragment>
                  ))}
                  <th className="px-3 pb-2 text-right text-[10px] text-slate-500 font-medium">R$</th>
                  <th className="px-3 pb-2 text-right text-[10px] text-slate-500 font-medium">%</th>
                </tr>
              </thead>
              <tbody>
                <tr style={{ background: '#122440', borderBottom: '1px solid #24406A' }}>
                  <td className="px-3 py-2.5 font-bold text-white" style={{ borderRight: '1px solid #1E3050' }}>TOTAL — todas as operações</td>
                  <Celulas v={tAnt} visao={visao} />
                  <Celulas v={tAtual} visao={visao} />
                  <LinhaVariacao antes={totAnt} depois={totAtual} />
                </tr>
                {linhas.map(l => {
                  const ant = totalValores(l.porAno[anoAnt]), atual = totalValores(l.porAno[anoAtual]);
                  const aberto = aberta === l.chave;
                  return (
                    <Fragment key={l.chave}>
                      <tr
                        onClick={() => setAberta(aberto ? null : l.chave)}
                        className="cursor-pointer hover:brightness-125"
                        style={{ borderTop: '1px solid #16243A', background: aberto ? '#0F1E36' : undefined }}
                        title="Ver as NCs"
                      >
                        <td className="px-3 py-2 text-slate-200" style={{ borderRight: '1px solid #1E3050' }}>
                          <span className="text-slate-500 mr-1.5">{aberto ? '▾' : '▸'}</span>
                          {apelidoOperacao(l.operacao)}
                          <span className="ml-2 text-[10px] font-mono text-slate-600">{l.pi}</span>
                        </td>
                        <Celulas v={l.porAno[anoAnt]} visao={visao} />
                        <Celulas v={l.porAno[anoAtual]} visao={visao} />
                        <LinhaVariacao antes={ant} depois={atual} />
                      </tr>
                      {aberto && <DetalheNcs linha={l} anoAnt={anoAnt} anoAtual={anoAtual} colSpan={COLS} />}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <OrigemPedidos linhas={linhas} anoAnt={anoAnt} anoAtual={anoAtual} />

        {/* Nota metodológica */}
        <section className="rounded-lg px-4 py-3 text-[11px] leading-relaxed space-y-1" style={{ background: '#0F1E36', border: '1px solid #24406A', color: '#A9C4E8' }}>
          <p className="font-semibold text-white">Como os valores são calculados</p>
          <p>
            Soma o que o COMAE descentralizou para o CELOG (UGR 120071) e para a DIRMAB (UGR 120038) em
            339030 e 339039, menos o que eles devolveram ao COMAE. Em {anoAtual} é o mesmo cálculo do Descentralizado do Painel COMAE
            (filtre a OM CELOG ou DIRMAB lá e os valores batem). Em {anoAnt} a passagem do crédito da UGR do COMAE para a do
            CELOG/DIRMAB era feita na DIRAD em documento sem NC; ela é lida do relatório CREDITO_COMAE.
          </p>
          <p>
            <span className="text-white">Por componente (CLHV):</span> a nota da passagem do COMAE quase sempre diz só "material de
            consumo" ou "serviço". O componente vem da nota seguinte, da DIREF ao CELOG, achada pelo mesmo valor, ano, operação e
            UGR ("COMBUST AVC" ou "CLHV (COMB)" = combustível; "SUP/MANUT AVC" ou "CLHV (SUP/MN)" = suprimento em 339030 ou
            manutenção em 339039). Vale a ND de chegada, porque às vezes ela muda no caminho (troca de QDD). Sem nota de chegada,
            vale a descrição do próprio documento. "Sem identificação" inclui notas que citam combustível e suprimento juntos e
            créditos que não são do CLHV (ex.: Semana da Pátria). Abra a operação para ver o componente e a nota de cada documento.
          </p>
          <p>
            <span className="text-white">Direto do EMAER:</span> crédito do CLHV que o EMAER mandou ao CELOG/DIRMAB sem passar pelo
            COMAE (pedido "…/EMAER-5SC2/…"), nas operações em que o COMAE atuou no ano (ex.: MAFFS {anoAtual}). Veja a divisão na
            visão "Por origem". Remanejamentos pedidos pelo próprio CELOG/DIRMAB, pelo COMGAP ou pelo COMPREP não entram.
          </p>
          <p>
            A mesma operação muda de PI a cada ano e é juntada pelo nome; a Ágata Amazônia de 2025 é a Ágata Amazônia Ocidental de
            2026. O PI genérico "OPERACOES" de 2025 é separado pela ação: 21I2 = apoio aos brasileiros deportados dos EUA; as demais,
            Operação BRICS. O PI "ESTADO DO AMAZONAS." foi a Op Amanaci em 2025 e o MAFFS em 2026. O Programa Calha Norte
            vem em dois PIs e aparece numa linha só. PIs cujo nome não diz a missão levam o nome dela, tirado das notas
            (2025: "ESTADO DE SAO PAULO." = apoio à Defesa Civil de SP; "ADMINISTRACAO DA UNIDADE" = Operação AOE, apoio à
            AEB; "TAXA ADMINISTRATIVA DA SDR" = apoio aéreo ao MIDR; destaque do Senado = apoio à Comissão de Infraestrutura).
          </p>
          <p className="opacity-80">Fontes: Painel COMAE ({anoAtual}) e aba CREDITO_COMAE do Tesouro Gerencial ({anoAnt}). Clique numa operação para ver os documentos.</p>
        </section>
      </div>
    </div>
  );
}

/** Quem pediu o crédito que chegou ao CELOG (órgão citado em "PEDIDO NR …/ÓRGÃO/AAAA"). */
function OrigemPedidos({ linhas, anoAnt, anoAtual }: { linhas: LinhaComparativo[]; anoAnt: number; anoAtual: number }) {
  const mapa = new Map<string, { ant: number; atual: number }>();
  for (const l of linhas) for (const n of l.ncs) {
    if (n.ano !== anoAnt && n.ano !== anoAtual) continue;
    const v = mapa.get(n.pedido) ?? { ant: 0, atual: 0 };
    if (n.ano === anoAnt) v.ant += n.valor; else v.atual += n.valor;
    mapa.set(n.pedido, v);
  }
  const itens = [...mapa.entries()]
    .filter(([, v]) => Math.abs(v.ant) >= 0.01 || Math.abs(v.atual) >= 0.01)
    .sort((a, b) => Math.max(b[1].ant, b[1].atual) - Math.max(a[1].ant, a[1].atual));

  return (
    <section className="rounded-2xl p-5" style={{ background: '#101C33', border: '1px solid #1E3050' }}>
      <h3 className="text-xs font-semibold text-white uppercase tracking-wider mb-1">Origem dos pedidos</h3>
      <p className="text-[10px] text-slate-500 mb-3">
        Órgão que pediu o crédito, conforme o "PEDIDO NR …" citado em cada NC. Valores negativos são devoluções pedidas pelo próprio CELOG/DIRMAB.
      </p>
      <table className="w-full max-w-2xl text-xs">
        <thead>
          <tr className="text-[10px] text-slate-500">
            <th className="text-left font-medium pb-1.5">Pedido</th>
            <th className="text-right font-medium pb-1.5" style={{ color: COR_ANT }}>{anoAnt}</th>
            <th className="text-right font-medium pb-1.5" style={{ color: COR_ATUAL }}>{anoAtual}</th>
            <th className="text-right font-medium pb-1.5">Variação</th>
          </tr>
        </thead>
        <tbody>
          {itens.map(([org, v]) => {
            const vr = variacao(v.ant, v.atual);
            return (
              <tr key={org} style={{ borderTop: '1px solid #16243A' }}>
                <td className="py-1.5 text-slate-300">{org}</td>
                <td className="py-1.5 text-right tabular-nums text-slate-400">{brl(v.ant)}</td>
                <td className="py-1.5 text-right tabular-nums text-slate-200">{brl(v.atual)}</td>
                <td className="py-1.5 text-right tabular-nums font-semibold" style={{ color: vr.cor }}>{vr.txt}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

function LinhaVariacao({ antes, depois }: { antes: number; depois: number }) {
  const v = variacao(antes, depois);
  const dif = depois - antes;
  return (
    <>
      <td className="px-3 py-2 text-right tabular-nums" style={{ color: dif > 0 ? '#3FB07A' : dif < 0 ? '#E06A6A' : '#8A97AC' }}>
        {Math.abs(dif) < 0.01 ? '—' : `${dif > 0 ? '+' : '−'}${brl(Math.abs(dif))}`}
      </td>
      <td className="px-3 py-2 text-right tabular-nums font-semibold" style={{ color: v.cor }}>{v.txt}</td>
    </>
  );
}
