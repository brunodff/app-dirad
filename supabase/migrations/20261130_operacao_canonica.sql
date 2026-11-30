-- Um mesmo PI às vezes chega na planilha com dois nomes (o SIAFI muda a descrição no meio do ano,
-- ex.: "OP. OPERACAO AGATA ORIENTAL 2026" e "OP. OPERACAO AGATA ORIENTAL 2026 - COEX").
-- O app agrupa pelo nome, então o crédito ficava numa operação e a execução em outra (disponível
-- negativo), e desativar um dos nomes escondia só metade do PI.
--
-- Esta view diz, a partir do relatório CREDITO_COMAE (que traz o código do PI), qual nome
-- alternativo vale como qual nome principal: o mais frequente do PI. A ingestão (/api/sync)
-- troca os nomes alternativos pelo principal antes de gravar.

CREATE OR REPLACE VIEW public.operacao_canonica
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
),
pares AS (
  SELECT n.nome, c.canonico
  FROM nomes n
  JOIN canon c USING (pi_cod)
  WHERE n.nome <> c.canonico
    -- um nome que é o principal de algum PI nunca é trocado
    AND n.nome NOT IN (SELECT canonico FROM canon)
)
-- nome que aparece em mais de um PI só é trocado se todos apontarem para o mesmo principal
SELECT nome, min(canonico) AS canonico
FROM pares
GROUP BY nome
HAVING count(DISTINCT canonico) = 1;
