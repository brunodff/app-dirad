// Testes da escolha das chaves do Supabase (nome novo tem preferência; chave no lugar errado é recusada).
// Chaves fictícias, montadas aqui. Rodar na pasta do app:  npm test   (Node 22.18+ lê o .ts direto)

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { chaveBemFormada, chavePublicaSupabase, chaveSecretaSupabase, tipoDaChave } from '../app/lib/env.server.ts';

const NOMES = ['SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_SECRET_KEY', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY'];

/** JWT de mentira no formato das chaves antigas: só o papel importa, a assinatura é inventada. */
function jwtFalso(papel) {
  const parte = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  return `${parte({ alg: 'HS256', typ: 'JWT' })}.${parte({ iss: 'supabase', ref: 'projetodeteste', role: papel })}.assinatura-inventada`;
}

const ANON = jwtFalso('anon');
const SERVICE = jwtFalso('service_role');
const PUBLICA = 'sb_publishable_chave_de_teste';
const SECRETA = 'sb_secret_chave_de_teste';

/** Cadastra as variáveis como a hospedagem faz (objeto copiado para globalThis a cada requisição). */
function ambiente(vars) {
  globalThis.__cfEnv__ = vars;
}

beforeEach(() => {
  for (const n of NOMES) delete process.env[n];
  globalThis.__cfEnv__ = undefined;
});

test('o formato diz o tipo da chave', () => {
  assert.equal(tipoDaChave(PUBLICA), 'publica');
  assert.equal(tipoDaChave(SECRETA), 'secreta');
  assert.equal(tipoDaChave(ANON), 'publica');
  assert.equal(tipoDaChave(SERVICE), 'secreta');
  assert.equal(tipoDaChave('qualquer-outra-coisa'), 'desconhecida');
  assert.equal(tipoDaChave('a.b.c'), 'desconhecida');
  assert.equal(tipoDaChave(''), 'desconhecida');
});

test('só com os nomes antigos, valem as chaves antigas', () => {
  ambiente({ SUPABASE_ANON_KEY: ANON, SUPABASE_SERVICE_ROLE_KEY: SERVICE });
  assert.equal(chavePublicaSupabase(), ANON);
  assert.equal(chaveSecretaSupabase(), SERVICE);
});

test('com os dois nomes cadastrados, vale o novo', () => {
  ambiente({
    SUPABASE_ANON_KEY: ANON, SUPABASE_SERVICE_ROLE_KEY: SERVICE,
    SUPABASE_PUBLISHABLE_KEY: PUBLICA, SUPABASE_SECRET_KEY: SECRETA,
  });
  assert.equal(chavePublicaSupabase(), PUBLICA);
  assert.equal(chaveSecretaSupabase(), SECRETA);
});

test('só com os nomes novos, funciona sem os antigos', () => {
  ambiente({ SUPABASE_PUBLISHABLE_KEY: PUBLICA, SUPABASE_SECRET_KEY: SECRETA });
  assert.equal(chavePublicaSupabase(), PUBLICA);
  assert.equal(chaveSecretaSupabase(), SECRETA);
});

test('variável nova vazia não derruba a antiga', () => {
  ambiente({
    SUPABASE_ANON_KEY: ANON, SUPABASE_SERVICE_ROLE_KEY: SERVICE,
    SUPABASE_PUBLISHABLE_KEY: '', SUPABASE_SECRET_KEY: '',
  });
  assert.equal(chavePublicaSupabase(), ANON);
  assert.equal(chaveSecretaSupabase(), SERVICE);
});

test('no computador local, lê do process.env', () => {
  process.env.SUPABASE_PUBLISHABLE_KEY = PUBLICA;
  process.env.SUPABASE_SECRET_KEY = SECRETA;
  assert.equal(chavePublicaSupabase(), PUBLICA);
  assert.equal(chaveSecretaSupabase(), SECRETA);
});

test('chave secreta cadastrada no lugar da pública nunca vai para o navegador', (t) => {
  const avisos = t.mock.method(console, 'error', () => {});
  for (const secreta of [SECRETA, SERVICE]) {
    ambiente({ SUPABASE_PUBLISHABLE_KEY: secreta, SUPABASE_ANON_KEY: ANON });
    assert.equal(chavePublicaSupabase(), '');
    ambiente({ SUPABASE_ANON_KEY: secreta });
    assert.equal(chavePublicaSupabase(), '');
  }
  assert.equal(avisos.mock.callCount(), 4);
  // o aviso não repete a chave
  for (const chamada of avisos.mock.calls) {
    assert.ok(!String(chamada.arguments[0]).includes('chave_de_teste'));
    assert.ok(!String(chamada.arguments[0]).includes('assinatura-inventada'));
  }
});

test('sem chave pública, devolve vazio (o login avisa que a configuração está incompleta)', () => {
  ambiente({ SUPABASE_SECRET_KEY: SECRETA });
  assert.equal(chavePublicaSupabase(), '');
});

test('sem chave secreta, lança erro que diz o nome da variável', () => {
  ambiente({ SUPABASE_PUBLISHABLE_KEY: PUBLICA });
  assert.throws(() => chaveSecretaSupabase(), /SUPABASE_SECRET_KEY/);
});

// Valores colados errado, como acontece no painel: chave ainda mascarada, com texto junto ou partida em linhas.
const MALFORMADAS = [
  'sb_secret_chave\u2022\u2022\u2022\u2022\u2022',
  'Secret keys sb_secret_chave_de_teste',
  'sb_secret_chave de_teste',
  'sb_secret_chave \nde_teste',
];

test('chave bem formada só tem caractere visível do ASCII', () => {
  for (const boa of [PUBLICA, SECRETA, ANON, SERVICE]) assert.equal(chaveBemFormada(boa), true);
  for (const ruim of [...MALFORMADAS, '']) assert.equal(chaveBemFormada(ruim), false);
});

test('espaço e quebra de linha nas pontas são aparados', () => {
  ambiente({ SUPABASE_PUBLISHABLE_KEY: `  ${PUBLICA}\n`, SUPABASE_SECRET_KEY: `${SECRETA}\r\n` });
  assert.equal(chavePublicaSupabase(), PUBLICA);
  assert.equal(chaveSecretaSupabase(), SECRETA);
});

test('chave copiada em duas linhas é emendada, sem aviso', (t) => {
  const avisos = t.mock.method(console, 'error', () => {});
  for (const quebra of ['\n', '\r\n', '\t', '\n\n']) {
    ambiente({
      SUPABASE_ANON_KEY: ANON, SUPABASE_SERVICE_ROLE_KEY: SERVICE,
      SUPABASE_PUBLISHABLE_KEY: `sb_publishable_chave${quebra}_de_teste`,
      SUPABASE_SECRET_KEY: `sb_secret_chave${quebra}_de_teste\n`,
    });
    assert.equal(chavePublicaSupabase(), PUBLICA);
    assert.equal(chaveSecretaSupabase(), SECRETA);
  }
  assert.equal(avisos.mock.callCount(), 0);
});

test('chave nova malformada é ignorada: vale a antiga, e o aviso não repete o valor', (t) => {
  const avisos = t.mock.method(console, 'error', () => {});
  for (const ruim of MALFORMADAS) {
    ambiente({
      SUPABASE_ANON_KEY: ANON, SUPABASE_SERVICE_ROLE_KEY: SERVICE,
      SUPABASE_PUBLISHABLE_KEY: ruim, SUPABASE_SECRET_KEY: ruim,
    });
    assert.equal(chavePublicaSupabase(), ANON);
    assert.equal(chaveSecretaSupabase(), SERVICE);
  }
  assert.equal(avisos.mock.callCount(), MALFORMADAS.length * 2);
  const textos = avisos.mock.calls.map((chamada) => String(chamada.arguments[0]));
  assert.ok(textos.some((texto) => texto.includes('SUPABASE_SECRET_KEY')));
  assert.ok(textos.some((texto) => texto.includes('SUPABASE_PUBLISHABLE_KEY')));
  for (const texto of textos) {
    assert.ok(!texto.includes('sb_secret_'));
    assert.ok(!texto.includes('de_teste'));
  }
});

test('chave malformada sem outra para valer: a secreta lança erro e a pública devolve vazio', (t) => {
  t.mock.method(console, 'error', () => {});
  ambiente({ SUPABASE_PUBLISHABLE_KEY: MALFORMADAS[0], SUPABASE_SECRET_KEY: MALFORMADAS[0] });
  assert.equal(chavePublicaSupabase(), '');
  assert.throws(() => chaveSecretaSupabase(), (erro) => {
    assert.match(erro.message, /SUPABASE_SECRET_KEY/);
    assert.ok(!erro.message.includes('sb_secret_'));
    return true;
  });
});

test('chave pública cadastrada no lugar da secreta lança erro e não repete a chave', () => {
  for (const publica of [PUBLICA, ANON]) {
    ambiente({ SUPABASE_SECRET_KEY: publica, SUPABASE_SERVICE_ROLE_KEY: SERVICE });
    assert.throws(() => chaveSecretaSupabase(), (erro) => {
      assert.match(erro.message, /chave pública/);
      assert.ok(!erro.message.includes(publica));
      return true;
    });
  }
});
