-- Código do PI nas tabelas do app. Desde 18/12/2026 a planilha manda a coluna PI_COD nas abas
-- BD_CREDITO e BD_EMPENHOS (o relatório do Tesouro já trazia o código; o Apps Script jogava fora).
-- Colunas opcionais: o sync antigo continua funcionando sem elas.

ALTER TABLE public.movimentos_credito ADD COLUMN IF NOT EXISTS pi_cod text;
ALTER TABLE public.empenhos           ADD COLUMN IF NOT EXISTS pi_cod text;
CREATE INDEX IF NOT EXISTS idx_movimentos_credito_pi_cod ON public.movimentos_credito (pi_cod);
CREATE INDEX IF NOT EXISTS idx_empenhos_pi_cod ON public.empenhos (pi_cod);

-- Nome principal de cada PI, por par (PI, nome alternativo). Com o código na linha, a troca não
-- precisa das restrições da operacao_canonica (que compara só nomes): o código desfaz a ambiguidade.
CREATE OR REPLACE VIEW public.operacao_canonica_pi
WITH (security_invoker = true) AS
WITH ult AS (
  SELECT max(lote) AS lote FROM public.credito_comae
),
nomes AS (
  SELECT c.pi_cod, c.pi_nome AS nome, count(*) AS n
  FROM public.credito_comae c
  JOIN ult ON c.lote = ult.lote
  WHERE c.pi_cod IS NOT NULL AND c.pi_cod NOT IN ('', '-8', '-9')
    AND c.pi_nome IS NOT NULL AND c.pi_nome <> ''
  GROUP BY c.pi_cod, c.pi_nome
),
canon AS (
  SELECT DISTINCT ON (pi_cod) pi_cod, nome AS canonico
  FROM nomes
  ORDER BY pi_cod, n DESC, nome
)
SELECT n.pi_cod, n.nome, c.canonico
FROM nomes n
JOIN canon c USING (pi_cod)
WHERE n.nome <> c.canonico;
