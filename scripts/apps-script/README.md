# Apps Script da planilha "Crédito Disponível"

Cópia do projeto do Apps Script vinculado à planilha (conta a10.comae). O código roda lá, não aqui:
estes arquivos servem de histórico e de base para editar. Ao mudar algo na planilha, atualize a cópia.

| Arquivo | O que faz |
|---|---|
| `Codigo.gs` | Às 8h importa o anexo do e-mail CREDITO_COMAE (assinatura do Tesouro Gerencial) para a aba CREDITO_COMAE. |
| `Leitor.gs` | `sincronizarTudo()`: importa os e-mails CREDITO_COMAE e EMPENHOS_COMAE, monta as abas de visualização e as bases BD_CREDITO / BD_EMPENHOS que o app recebe. |
| `app.gs` | Envio ao app (`verificarEEnviar` a cada 5 min). Igual a `scripts/apps-script-push.js`. |
| `PTAX.gs` | Cotações PTAX do Banco Central na aba BD_PTAX_BCB. |
| `PUSH.gs` | Vazio (desativado em 18/12/2026). |

`original-2026-12-18/` guarda os arquivos como estavam antes das mudanças de 18/12/2026.

Os identificadores do Google (pasta temporária do Drive e planilha) no `Codigo.gs` foram trocados por
marcadores nesta cópia: os valores reais ficam só no projeto da planilha.
