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
 * Chave pública: é enviada ao navegador (presença em tempo real) e usada no login.
 * Devolve '' quando falta, e também quando o valor cadastrado é uma chave secreta,
 * para que um engano no cadastro nunca mande a chave secreta ao navegador.
 */
export function chavePublicaSupabase(): string {
  const valor = optEnv('SUPABASE_PUBLISHABLE_KEY') || optEnv('SUPABASE_ANON_KEY');
  if (valor && tipoDaChave(valor) === 'secreta') {
    console.error('[env] A variável da chave pública do Supabase contém uma chave secreta e foi ignorada. Corrija SUPABASE_PUBLISHABLE_KEY (ou SUPABASE_ANON_KEY) na hospedagem.');
    return '';
  }
  return valor;
}

/** Chave secreta: só no servidor, passa por cima do RLS. Lança erro quando falta ou quando é uma chave pública. */
export function chaveSecretaSupabase(): string {
  const valor = optEnv('SUPABASE_SECRET_KEY') || optEnv('SUPABASE_SERVICE_ROLE_KEY');
  if (!valor) throw new Error('Env var ausente: SUPABASE_SECRET_KEY (ou SUPABASE_SERVICE_ROLE_KEY)');
  if (tipoDaChave(valor) === 'publica') {
    throw new Error('A variável da chave secreta do Supabase contém uma chave pública. Corrija SUPABASE_SECRET_KEY (ou SUPABASE_SERVICE_ROLE_KEY) na hospedagem.');
  }
  return valor;
}
