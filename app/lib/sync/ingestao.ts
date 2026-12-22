/**
 * Ingestão idempotente: recebe dados brutos do Apps Script, classifica e
 * persiste no Supabase. Reprocessar a mesma planilha não duplica registros.
 */

import { supabaseAdmin } from '../supabase.server';
import { classificar } from '../engine/classificar';
import { parseData, normalizaNd, normalizaUg, parseValor, ehSemInfo } from '../engine/normalizar';
import type { MovimentoCredito, EmpenhoRow, ConfigEngine } from '../engine/types';

// ── PARSERS DE LINHA ──────────────────────────────────────────────────────────

/** Converte uma linha da BD_CREDITO (objeto chave→valor) para MovimentoCredito. */
function parseLinhaCreditoRecord(row: Record<string, unknown>): MovimentoCredito | null {
  const valor = parseValor(row['VALOR']);
  if (valor === 0) return null;

  const ugRespCod = normalizaUg(row['UG_RESP_COD']);
  const ugRespNome = String(row['UG_RESP_NOME'] ?? '').trim();
  const ugExecCod = normalizaUg(row['UG_EXEC_COD']);
  const ugExecNome = String(row['UG_EXEC_NOME'] ?? '').trim();

  if (ehSemInfo(ugRespCod, ugRespNome)) return null;
  if (ehSemInfo(ugExecCod, ugExecNome)) return null;

  return {
    operacao:      String(row['OPERACAO']      ?? '').trim() || '(SEM OPERAÇÃO)',
    ugExecCod,
    ugExecNome,
    data:          parseData(row['DATA']),
    nc:            String(row['NC']            ?? '').trim() || 'SEM NC',
    descricao:     String(row['DESCRICAO']     ?? '').trim(),
    ugRespCod,
    ugRespNome,
    ndCod:         normalizaNd(row['ND_COD']),
    ndNome:        String(row['ND_NOME']       ?? '').trim(),
    favorecidoCod: normalizaUg(row['FAVORECIDO_COD']),
    favorecidoNome: String(row['FAVORECIDO_NOME'] ?? '').trim(),
    origemCod:     normalizaUg(row['ORIGEM_COD']),
    origemNome:    String(row['ORIGEM_NOME']   ?? '').trim(),
    valor,
    pedido:        String(row['PEDIDO']        ?? '').trim(),
    acaoCod:       String(row['ACAO_COD']      ?? '').trim(),
    acaoNome:      String(row['ACAO_NOME']     ?? '').trim(),
    piCod:         piCodDe(row['PI_COD']),
  };
}

/** Código do PI da planilha; "-8"/"-9" (sem informação) e vazio viram undefined. */
function piCodDe(v: unknown): string | undefined {
  const s = String(v ?? '').trim().replace(/^'/, '');
  return s && !/^-[89]$/.test(s) ? s : undefined;
}

/** Converte uma linha da BD_EMPENHOS. */
function parseLinhEmpenhosRecord(row: Record<string, unknown>): EmpenhoRow | null {
  const ugRespCod = normalizaUg(row['UG_RESP_COD']);
  const ugRespNome = String(row['UG_RESP_NOME'] ?? '').trim();
  const ugExecCod = normalizaUg(row['UG_EXEC_COD']);
  const ugExecNome = String(row['UG_EXEC_NOME'] ?? '').trim();

  if (ehSemInfo(ugRespCod, ugRespNome)) return null;
  if (ehSemInfo(ugExecCod, ugExecNome)) return null;

  return {
    operacao:     String(row['OPERACAO']     ?? '').trim() || '(SEM OPERAÇÃO)',
    ugExecCod,
    ugExecNome,
    ugRespCod,
    ugRespNome,
    ndCod:        normalizaNd(row['ND_COD']),
    ndNome:       String(row['ND_NOME']      ?? '').trim(),
    subop:        String(row['SUBOP']        ?? '').trim() || null,
    disponivel:   parseValor(row['DISPONIVEL']),
    aLiquidar:    parseValor(row['A_LIQUIDAR']),
    emLiquidacao: parseValor(row['EM_LIQUIDACAO']),
    liqAPagar:    parseValor(row['LIQ_A_PAGAR']),
    pago:         parseValor(row['PAGO']),
    total:        parseValor(row['TOTAL']),
    acaoCod:      String(row['ACAO_COD']     ?? '').trim(),
    acaoNome:     String(row['ACAO_NOME']    ?? '').trim(),
    piCod:        piCodDe(row['PI_COD']),
  };
}

// ── PAYLOAD DO APPS SCRIPT ────────────────────────────────────────────────────

export interface SyncPayload {
  credito:  Record<string, unknown>[];
  empenhos: Record<string, unknown>[];
}

// ── INGESTÃO PRINCIPAL ────────────────────────────────────────────────────────

export interface ResultadoIngestao {
  syncId: number;
  creditoRecebido: number;
  creditoProcessado: number;
  empenhosRecebido: number;
  erros: string[];
}

/** Nomes que a planilha de execução usa quando o SIAFI não reconhece o código do PI. */
const OPERACOES_SEM_PI = new Set(['CODIGO INEXISTENTE NO SIAFI']);

/**
 * Executa uma gravação com até 3 tentativas (o banco às vezes responde 522, tempo esgotado).
 * Devolve a mensagem do último erro, ou null se gravou.
 */
async function comRetentativas(gravar: () => PromiseLike<{ error: { message: string } | null }>): Promise<string | null> {
  let ultimo = '';
  for (let tentativa = 1; tentativa <= 3; tentativa++) {
    const { error } = await gravar();
    if (!error) return null;
    ultimo = error.message;
    if (tentativa < 3) await new Promise(r => setTimeout(r, 1500 * tentativa));
  }
  return ultimo;
}

/**
 * Nome alternativo → nome principal do PI (view operacao_canonica). Se uma operação foi
 * desativada pelo nome alternativo, a desativação passa para o nome principal, para valer no PI
 * inteiro. Falha aqui não impede o sync: os nomes ficam como vieram.
 */
async function carregarNomesPrincipais(db: ReturnType<typeof supabaseAdmin>, erros: string[]): Promise<Map<string, string>> {
  const { data, error } = await db.from('operacao_canonica').select('nome, canonico');
  if (error) {
    erros.push('Nomes principais dos PIs: ' + error.message);
    return new Map();
  }
  const mapa = new Map((data ?? []).map(r => [String(r.nome), String(r.canonico)]));
  if (mapa.size === 0) return mapa;

  const { data: config } = await db.from('config_operacoes').select('operacao').in('operacao', [...mapa.keys(), ...mapa.values()]);
  const existentes = new Set((config ?? []).map(c => String(c.operacao)));
  for (const [nome, canonico] of mapa) {
    if (!existentes.has(nome) || existentes.has(canonico)) continue;
    const { error: e } = await db.from('config_operacoes').update({ operacao: canonico }).eq('operacao', nome);
    if (e) erros.push(`Desativação de "${nome}" → "${canonico}": ${e.message}`);
  }
  return mapa;
}

/**
 * "PI|nome alternativo" → nome principal do PI (view operacao_canonica_pi). Com o código do PI na
 * linha, a troca é exata: não depende de o nome alternativo ser único entre os PIs.
 */
async function carregarNomesPorPi(db: ReturnType<typeof supabaseAdmin>, erros: string[]): Promise<Map<string, string>> {
  const { data, error } = await db.from('operacao_canonica_pi').select('pi_cod, nome, canonico');
  if (error) {
    erros.push('Nomes principais por PI: ' + error.message);
    return new Map();
  }
  return new Map((data ?? []).map(r => [`${r.pi_cod}|${r.nome}`, String(r.canonico)]));
}

export async function ingerir(
  payload: SyncPayload,
  config: ConfigEngine = {},
): Promise<ResultadoIngestao> {
  const db = supabaseAdmin();
  const erros: string[] = [];

  // Registra o início do sync
  const { data: syncRow, error: syncErr } = await db
    .from('sync_log')
    .insert({ status: 'EM_ANDAMENTO' })
    .select('id')
    .single();

  if (syncErr || !syncRow) {
    throw new Error('Falha ao criar sync_log: ' + syncErr?.message);
  }
  const syncId: number = syncRow.id;

  try {
    // ── Carrega exceções NC configuradas pelo ADEZ ───────────────────────────
    const { data: excecoesNcDb } = await db
      .from('excecoes_nc')
      .select('nc, operacao')
      .eq('ativo', true);

    const configFinal: ConfigEngine = {
      ...config,
      excecoesNC: excecoesNcDb ?? [],
    };

    // ── Nome principal de cada PI ────────────────────────────────────────────
    // Um PI às vezes chega com dois nomes (ex.: "...AGATA ORIENTAL 2026" e "...2026 - COEX"); sem
    // unificar, o crédito fica numa operação e a execução na outra. A view vem do relatório
    // CREDITO_COMAE, que traz o código do PI.
    // Com o código do PI na linha (coluna PI_COD), vale o par PI + nome; sem ele, só o nome.
    const nomePrincipal = await carregarNomesPrincipais(db, erros);
    const nomePorPi = await carregarNomesPorPi(db, erros);
    const principal = (op: string, piCod?: string) =>
      (piCod ? nomePorPi.get(`${piCod}|${op}`) : undefined) ?? nomePrincipal.get(op) ?? op;

    // ── Parse de crédito ─────────────────────────────────────────────────────
    const registrosBrutos: MovimentoCredito[] = [];
    // Diagnóstico: linhas da planilha que não viram movimento (valor 0 ou UG "sem informação")
    const descartadosCredito: Record<string, unknown>[] = [];
    for (const row of payload.credito) {
      try {
        const r = parseLinhaCreditoRecord(row);
        if (r) registrosBrutos.push({ ...r, operacao: principal(r.operacao, r.piCod) });
        else if (parseValor(row['VALOR']) !== 0) {
          descartadosCredito.push({
            nc: row['NC'], operacao: row['OPERACAO'], valor: row['VALOR'], nd: row['ND_COD'],
            ug_exec: `${row['UG_EXEC_COD'] ?? ''} ${row['UG_EXEC_NOME'] ?? ''}`.trim(),
            ug_resp: `${row['UG_RESP_COD'] ?? ''} ${row['UG_RESP_NOME'] ?? ''}`.trim(),
          });
        }
      } catch (e) {
        erros.push('Parse crédito: ' + String(e));
      }
    }

    // ── Classificação ────────────────────────────────────────────────────────
    const classificados = classificar(registrosBrutos, configFinal);
    // Exercício desta carga (o ano mais recente da planilha): a purga abaixo só mexe nele
    const exercicio = classificados[0]?.exercicio ?? new Date().getFullYear();

    // ── Carrega overrides ativos ─────────────────────────────────────────────
    const { data: overrides } = await db
      .from('overrides')
      .select('nc, nd_cod, tipo, valor_novo, motivo')
      .eq('ativo', true);

    // ── Aplica overrides ─────────────────────────────────────────────────────
    if (overrides?.length) {
      const overrideMap = new Map<string, typeof overrides[0]>();
      for (const ov of overrides) {
        overrideMap.set(ov.nc + '|' + (ov.nd_cod ?? ''), ov);
      }

      for (const m of classificados) {
        const ov =
          overrideMap.get(m.nc + '|' + m.ndCod) ??
          overrideMap.get(m.nc + '|');

        if (!ov) continue;

        if (ov.tipo === 'EXCLUIR') {
          m.tipoCalculado = 'IGNORADO';
        } else if (ov.tipo === 'RECLASSIFICAR' && ov.valor_novo?.tipo) {
          m.tipoCalculado = ov.valor_novo.tipo;
        } else if (ov.tipo === 'SUBOP' && ov.valor_novo?.subop !== undefined) {
          m.subop = ov.valor_novo.subop;
        }
      }
    }

    // ── Upsert movimentos ────────────────────────────────────────────────────
    // onConflict('hash_linha'): novos inserem, existentes atualizam tipo e subop.
    const rows = classificados.map(m => ({
      operacao:        m.operacao,
      ug_exec_cod:     m.ugExecCod,
      ug_exec_nome:    m.ugExecNome,
      data:            m.data,
      nc:              m.nc,
      descricao:       m.descricao,
      ug_resp_cod:     m.ugRespCod,
      ug_resp_nome:    m.ugRespNome,
      nd_cod:          m.ndCod,
      nd_nome:         m.ndNome,
      favorecido_cod:  m.favorecidoCod,
      favorecido_nome: m.favorecidoNome,
      origem_cod:      m.origemCod,
      origem_nome:     m.origemNome,
      valor:           m.valor,
      pedido:          m.pedido,
      exercicio:       m.exercicio,
      tipo_calculado:  m.tipoCalculado,
      subop:           m.subop,
      ug_destino_cod:  m.ugDestinoCod,
      ug_destino_nome: m.ugDestinoNome,
      hash_linha:      m.hashLinha,
      sync_id:         syncId,
      atualizado_em:   new Date().toISOString(),
      acao_cod:        m.acaoCod ?? null,
      acao_nome:       m.acaoNome ?? null,
      pi_cod:          m.piCod ?? null,
    }));

    // Upsert em lotes de 500 para evitar payload excessivo (com novas tentativas: o banco às
    // vezes responde 522 por tempo esgotado)
    const BATCH = 500;
    let creditoCompleto = true;
    for (let i = 0; i < rows.length; i += BATCH) {
      const lote = rows.slice(i, i + BATCH);
      const error = await comRetentativas(() => db
        .from('movimentos_credito')
        .upsert(lote, { onConflict: 'hash_linha', ignoreDuplicates: false }));
      if (error) {
        creditoCompleto = false;
        erros.push(`Upsert crédito lote ${i / BATCH}: ${error}`);
      }
    }

    // ── Purga de movimentos stale ────────────────────────────────────────────
    // O sync envia TODOS os movimentos do exercício. Qualquer row com sync_id
    // anterior ao atual não veio no push — foi corrigido/cancelado no SILOMS.
    // Marcar como IGNORADO para não distorcer os totais.
    // Só com a carga completa: se um lote falhou, as linhas dele ainda têm o sync_id antigo
    // e seriam ignoradas por engano até o próximo envio.
    if (creditoCompleto) {
      const { error: purgeErr } = await db
        .from('movimentos_credito')
        .update({ tipo_calculado: 'IGNORADO', atualizado_em: new Date().toISOString() })
        .eq('exercicio', exercicio)
        .lt('sync_id', syncId)
        .neq('tipo_calculado', 'IGNORADO');
      if (purgeErr) erros.push(`Purga stale: ${purgeErr.message}`);
    } else {
      erros.push('Purga não executada: a carga do crédito ficou incompleta (fica para o próximo envio).');
    }

    // ── Empenhos: substitui tudo (snapshot) ──────────────────────────────────
    const empRows: EmpenhoRow[] = [];
    for (const row of payload.empenhos) {
      try {
        const e = parseLinhEmpenhosRecord(row);
        if (e) empRows.push({ ...e, operacao: principal(e.operacao, e.piCod) });
      } catch (ex) {
        erros.push('Parse empenhos: ' + String(ex));
      }
    }

    // Execução lançada em PI que o SIAFI não reconhece ("CODIGO INEXISTENTE NO SIAFI"): vai para
    // a operação que tem o crédito no mesmo lugar (UG executora, UGR, ND e ação), se for uma só.
    const opsDoCredito = new Map<string, Map<string, number>>();
    for (const r of registrosBrutos) {
      const k = [r.ugExecCod, r.ugRespCod, r.ndCod, r.acaoCod ?? ''].join('|');
      const m = opsDoCredito.get(k) ?? new Map<string, number>();
      m.set(r.operacao, (m.get(r.operacao) ?? 0) + r.valor);
      opsDoCredito.set(k, m);
    }
    for (const e of empRows) {
      if (!OPERACOES_SEM_PI.has(e.operacao)) continue;
      const candidatas = [...(opsDoCredito.get([e.ugExecCod, e.ugRespCod, e.ndCod, e.acaoCod ?? ''].join('|')) ?? new Map())]
        .filter(([op, v]) => !OPERACOES_SEM_PI.has(op) && Math.abs(v) >= 0.01);
      if (candidatas.length === 1) e.operacao = candidatas[0][0];
    }

    let empenhosCompletos = true;
    if (empRows.length > 0) {
      // Grava o snapshot novo e só então apaga o anterior: se um lote falhar, o antigo fica
      const empDbRows = empRows.map(e => ({
        operacao:      e.operacao,
        ug_exec_cod:   e.ugExecCod,
        ug_exec_nome:  e.ugExecNome,
        ug_resp_cod:   e.ugRespCod,
        ug_resp_nome:  e.ugRespNome,
        nd_cod:        e.ndCod,
        nd_nome:       e.ndNome,
        subop:         e.subop,
        disponivel:    e.disponivel,
        a_liquidar:    e.aLiquidar,
        em_liquidacao: e.emLiquidacao,
        liq_a_pagar:   e.liqAPagar,
        pago:          e.pago,
        total:         e.total,
        sync_id:       syncId,
        acao_cod:      e.acaoCod ?? null,
        acao_nome:     e.acaoNome ?? null,
        pi_cod:        e.piCod ?? null,
      }));

      for (let i = 0; i < empDbRows.length; i += BATCH) {
        const lote = empDbRows.slice(i, i + BATCH);
        const error = await comRetentativas(() => db.from('empenhos').insert(lote));
        if (error) {
          empenhosCompletos = false;
          erros.push(`Insert empenhos lote ${i / BATCH}: ${error}`);
          break;
        }
      }
      if (empenhosCompletos) {
        const { error } = await db.from('empenhos').delete().neq('sync_id', syncId);
        if (error) erros.push(`Limpeza do snapshot anterior de empenhos: ${error.message}`);
      } else {
        // desfaz o snapshot parcial; o anterior continua valendo
        await db.from('empenhos').delete().eq('sync_id', syncId);
        erros.push('Execução não atualizada: a carga ficou incompleta (fica a do envio anterior).');
      }
    }

    // ── Finaliza sync_log ────────────────────────────────────────────────────
    await db
      .from('sync_log')
      .update({
        // PARCIAL = carga incompleta (as telas leem o último SUCESSO); outros avisos só ficam em erros
        status:              creditoCompleto && empenhosCompletos ? 'SUCESSO' : 'PARCIAL',
        concluido_em:        new Date().toISOString(),
        registros_credito:   classificados.length,
        registros_empenhos:  empRows.length,
        erros:               erros.length ? erros : null,
        detalhes: {
          payload_credito:     payload.credito.length,
          payload_empenhos:    payload.empenhos.length,
          colunas_credito:     Object.keys(payload.credito[0] ?? {}),
          colunas_empenhos:    Object.keys(payload.empenhos[0] ?? {}),
          descartados_credito: descartadosCredito.length,
          descartados_credito_amostra: descartadosCredito.slice(0, 200),
          hashes_duplicados:   classificados.length - new Set(classificados.map(c => c.hashLinha)).size,
        },
      })
      .eq('id', syncId);

    return {
      syncId,
      creditoRecebido:  registrosBrutos.length,
      creditoProcessado: classificados.length,
      empenhosRecebido: empRows.length,
      erros,
    };
  } catch (err) {
    // Marca sync como ERRO
    await db
      .from('sync_log')
      .update({
        status: 'ERRO',
        concluido_em: new Date().toISOString(),
        erros: [String(err)],
      })
      .eq('id', syncId);
    throw err;
  }
}
