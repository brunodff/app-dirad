-- As views do painel filtravam "exercicio = 2026". Passam a usar o exercício mais recente da base
-- (o mesmo critério do app e do Leitor.gs): em janeiro de 2027, quando a planilha mandar o ano novo,
-- o painel muda sozinho. Mesmas colunas, então CREATE OR REPLACE basta.

CREATE OR REPLACE VIEW public.resumo_por_operacao AS
WITH ex AS (
  SELECT max(exercicio) AS ano FROM movimentos_credito WHERE tipo_calculado <> 'IGNORADO'::tipo_movimento
), cred AS (
  SELECT movimentos_credito.operacao,
    sum(CASE WHEN movimentos_credito.tipo_calculado = 'RECEBIDO'::tipo_movimento THEN movimentos_credito.valor ELSE 0::numeric END) AS recebido,
    sum(CASE WHEN movimentos_credito.tipo_calculado = 'DESCENTRALIZADO'::tipo_movimento THEN abs(movimentos_credito.valor) ELSE 0::numeric END) AS descentr_saida,
    sum(CASE WHEN movimentos_credito.tipo_calculado = 'DEVOLUCAO'::tipo_movimento THEN abs(movimentos_credito.valor) ELSE 0::numeric END) AS devolucao
  FROM movimentos_credito, ex
  WHERE movimentos_credito.exercicio = ex.ano
  GROUP BY movimentos_credito.operacao
), emp AS (
  SELECT empenhos.operacao,
    sum(empenhos.a_liquidar + empenhos.em_liquidacao + empenhos.liq_a_pagar + empenhos.pago) AS empenhado
  FROM empenhos
  WHERE empenhos.ug_resp_cod = '120115'::text
  GROUP BY empenhos.operacao
)
SELECT c.operacao,
  round(c.recebido, 2) AS recebido,
  round(c.descentr_saida - COALESCE(c.devolucao, 0::numeric), 2) AS descentralizado,
  round(COALESCE(e.empenhado, 0::numeric), 2) AS empenhado,
  round(c.recebido - (c.descentr_saida - COALESCE(c.devolucao, 0::numeric)) - COALESCE(e.empenhado, 0::numeric), 2) AS disponivel
FROM cred c
  LEFT JOIN emp e USING (operacao);

CREATE OR REPLACE VIEW public.conferencia_35 AS
WITH ex AS (
  SELECT max(exercicio) AS ano FROM movimentos_credito WHERE tipo_calculado <> 'IGNORADO'::tipo_movimento
), cred AS (
  SELECT movimentos_credito.operacao,
    movimentos_credito.nd_cod,
    movimentos_credito.ug_exec_cod,
    sum(CASE WHEN movimentos_credito.tipo_calculado = 'RECEBIDO'::tipo_movimento THEN movimentos_credito.valor ELSE 0::numeric END) AS recebido,
    sum(CASE WHEN movimentos_credito.tipo_calculado = 'DESCENTRALIZADO'::tipo_movimento THEN abs(movimentos_credito.valor) ELSE 0::numeric END) AS descentr_saida,
    sum(CASE WHEN movimentos_credito.tipo_calculado = 'DEVOLUCAO'::tipo_movimento THEN abs(movimentos_credito.valor) ELSE 0::numeric END) AS devolucao
  FROM movimentos_credito, ex
  WHERE movimentos_credito.exercicio = ex.ano
  GROUP BY movimentos_credito.operacao, movimentos_credito.nd_cod, movimentos_credito.ug_exec_cod
), emp AS (
  SELECT DISTINCT ON (empenhos.operacao, empenhos.nd_cod, empenhos.ug_exec_cod, empenhos.ug_resp_cod) empenhos.operacao,
    empenhos.nd_cod,
    empenhos.ug_exec_cod,
    empenhos.ug_resp_cod,
    empenhos.disponivel,
    empenhos.a_liquidar + empenhos.em_liquidacao + empenhos.liq_a_pagar + empenhos.pago AS empenhado
  FROM empenhos
  ORDER BY empenhos.operacao, empenhos.nd_cod, empenhos.ug_exec_cod, empenhos.ug_resp_cod, empenhos.snapshot_em DESC
), joined AS (
  SELECT COALESCE(c.operacao, e.operacao) AS operacao,
    COALESCE(c.nd_cod, e.nd_cod) AS nd_cod,
    COALESCE(c.ug_exec_cod, e.ug_exec_cod) AS ug_exec_cod,
    e.ug_resp_cod,
    COALESCE(c.recebido, 0::numeric) AS recebido,
    COALESCE(c.descentr_saida, 0::numeric) AS descentr_saida,
    COALESCE(c.devolucao, 0::numeric) AS devolucao,
    COALESCE(e.empenhado, 0::numeric) AS empenhado,
    COALESCE(e.disponivel, 0::numeric) AS disponivel_planilha
  FROM cred c
    FULL JOIN emp e ON c.operacao = e.operacao AND c.nd_cod = e.nd_cod AND c.ug_exec_cod = e.ug_exec_cod
)
SELECT operacao,
  nd_cod,
  ug_exec_cod,
  ug_resp_cod,
  round(recebido, 2) AS recebido,
  round(descentr_saida - devolucao, 2) AS descentralizado,
  round(empenhado, 2) AS empenhado,
  round(recebido - (descentr_saida - devolucao) - empenhado, 2) AS disponivel_calculado,
  round(disponivel_planilha, 2) AS disponivel_planilha,
  round(recebido - (descentr_saida - devolucao) - empenhado - disponivel_planilha, 2) AS divergencia
FROM joined
ORDER BY (abs(recebido - (descentr_saida - devolucao) - empenhado - disponivel_planilha)) DESC NULLS LAST;
