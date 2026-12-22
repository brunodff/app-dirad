// Reads env vars from Cloudflare context (set on each request) with process.env fallback for local dev.
export function getEnv(key: string): string {
  const v = (globalThis as any).__cfEnv__?.[key] ?? process.env[key];
  if (!v) throw new Error(`Env var ausente: ${key}`);
  return v;
}

export function optEnv(key: string, fallback = ''): string {
  return (globalThis as any).__cfEnv__?.[key] ?? process.env[key] ?? fallback;
}

/**
 * Chaves do Supabase.
 *
 * O Supabase tem dois formatos de chave: o antigo (`anon` e `service_role`, JWT assinado com o
 * segredo do projeto) e o novo (`sb_publishable_...` e `sb_secret_...`, criadas e revogadas uma a
 * uma). O app aceita os dois nomes de variável e, quando o novo está preenchido, é ele que vale.
 * A troca é cadastrar a variável nova na hospedagem; voltar atrás é apagá-la.
 *
 *   SUPABASE_PUBLISHABLE_KEY (novo) ou SUPABASE_ANON_KEY (antigo)          vai para o navegador
 *   SUPABASE_SECRET_KEY (novo) ou SUPABASE_SERVICE_ROLE_KEY (antigo)       só no servidor
 */
export type TipoDeChave = 'secreta' | 'publica' | 'desconhecida';

/** Diz, pelo formato, se a chave passa por cima do RLS (secreta) ou respeita o RLS (pública). */
export function tipoDaChave(valor: string): TipoDeChave {
  if (valor.startsWith('sb_secret_')) return 'secreta';
  if (valor.startsWith('sb_publishable_')) return 'publica';
  const partes = valor.split('.');
  if (partes.length === 3) {
    try {
      const papel = JSON.parse(atob(partes[1].replace(/-/g, '+').replace(/_/g, '/'))).role;
      if (papel === 'service_role') return 'secreta';
      if (papel === 'anon') return 'publica';
    } catch {
      // não é um JWT: formato desconhecido
    }
  }
  return 'desconhecida';
}

/**
 * A chave viaja num cabeçalho HTTP: só cabe caractere visível do ASCII, sem espaço no meio,
 * quebra de linha nem símbolo (como o "•" da chave ainda mascarada no painel).
 */
export function chaveBemFormada(valor: string): boolean {
  return /^[\x21-\x7E]+$/.test(valor);
}

/**
 * Lê a chave pelo nome novo e, se ele faltar ou vier malformado, pelo nome antigo.
 * Espaço nas pontas é aparado, e quebra de linha ou tabulação em qualquer ponto é removida: o
 * painel do Supabase mostra a chave em dois pedaços, e copiá-la selecionando o texto traz uma
 * quebra de linha no meio. Um valor que ainda tenha caractere que não cabe num cabeçalho (espaço
 * no meio, símbolo) faria todo pedido ao Supabase falhar antes de sair do servidor, derrubando o
 * login; por isso ele é ignorado, com aviso no log que não repete o valor.
 */
function lerChave(nomeNovo: string, nomeAntigo: string): string {
  for (const nome of [nomeNovo, nomeAntigo]) {
    const valor = String(optEnv(nome)).replace(/[\r\n\t]+/g, '').trim();
    if (!valor) continue;
    if (chaveBemFormada(valor)) return valor;
    console.error(`[env] A variável ${nome} tem espaço, quebra de linha ou símbolo que não cabe numa chave e foi ignorada. Cole o valor de novo na hospedagem.`);
  }
  return '';
}

/**
 * Chave pública: é enviada ao navegador (presença em tempo real) e usada no login.
 * Devolve '' quando falta, e também quando o valor cadastrado é uma chave secreta,
 * para que um engano no cadastro nunca mande a chave secreta ao navegador.
 */
export function chavePublicaSupabase(): string {
  const valor = lerChave('SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_ANON_KEY');
  if (valor && tipoDaChave(valor) === 'secreta') {
    console.error('[env] A variável da chave pública do Supabase contém uma chave secreta e foi ignorada. Corrija SUPABASE_PUBLISHABLE_KEY (ou SUPABASE_ANON_KEY) na hospedagem.');
    return '';
  }
  return valor;
}

/** Chave secreta: só no servidor, passa por cima do RLS. Lança erro quando falta, quando está malformada ou quando é uma chave pública. */
export function chaveSecretaSupabase(): string {
  const valor = lerChave('SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY');
  if (!valor) throw new Error('Env var ausente ou malformada: SUPABASE_SECRET_KEY (ou SUPABASE_SERVICE_ROLE_KEY)');
  if (tipoDaChave(valor) === 'publica') {
    throw new Error('A variável da chave secreta do Supabase contém uma chave pública. Corrija SUPABASE_SECRET_KEY (ou SUPABASE_SERVICE_ROLE_KEY) na hospedagem.');
  }
  return valor;
}
