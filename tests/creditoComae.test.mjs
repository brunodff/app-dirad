// Testes dos nomes de operação do Comparativo (creditoComae.ts). Dados fictícios.
// Rodar na pasta do app:  npm test   (Node 22.18+ lê o .ts direto)

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nomeCanonico, nomeOperacao } from '../app/lib/creditoComae.ts';

test('PI genérico "OPERACOES" de 2025: ação 21I2 = deportados dos EUA; demais = BRICS', () => {
  assert.equal(nomeOperacao('CE0101OPERS', '21I2', 'OPERACOES', '', 2025), 'APOIO A DEPORTADOS DOS EUA');
  assert.match(nomeOperacao('CE0101OPERS', '2000', 'OPERACOES', '', 2025), /BRICS/);
  assert.equal(nomeOperacao('CE0101OPERS', '2000', 'OPERACOES', '', 2026), 'OPERACOES', 'só 2025 é separado');
});

test('mesmo PI, missão diferente por ano: Amanaci em 2025, MAFFS (nome do PI) em 2026', () => {
  assert.equal(nomeOperacao('AM0000HSOU0', '22BO', 'ESTADO DO AMAZONAS.', '', 2025), 'OP AMANACI');
  assert.equal(nomeOperacao('AM0000HSOU0', '22BO', 'ESTADO DO AMAZONAS.', '', 2026), 'ESTADO DO AMAZONAS.');
});

test('PIs cujo nome não diz a missão levam o nome da missão de 2025', () => {
  assert.equal(nomeOperacao('SP0000HSOU0', '22BO', 'ESTADO DE SAO PAULO.', '', 2025), 'APOIO A DEFESA CIVIL DE SAO PAULO');
  assert.equal(nomeOperacao('000501D2025', '2000', 'ADMINISTRACAO DA UNIDADE', '', 2025), 'OPERACAO AOE - APOIO A AEB');
  assert.equal(nomeOperacao('TA000045SDR', '20WQ', 'TAXA ADMINISTRATIVA DA SDR', '', 2025), 'APOIO AEREO AO MIDR');
  assert.equal(nomeOperacao('TA000045SDR', '20WQ', 'TAXA ADMINISTRATIVA DA SDR', '', 2026), 'TAXA ADMINISTRATIVA DA SDR',
    'outro ano não herda a missão');
});

test('destaque do Senado (Comissão de Infraestrutura) é evento, não "DESTAQUES"', () => {
  const desc = 'RESSARCIMENTO A FORCA AEREA BRASILEIRA C/CUSTOS DIARIAS PEDIDO12196/EMAER APOIO AEREO A DIL EXT COMISSAO DE SVC DE INFRA DO SENADO';
  assert.equal(nomeOperacao('D0000010000', '4061', 'DESTAQUES', desc, 2025), 'APOIO A COMISSAO DE INFRAESTRUTURA DO SENADO');
  assert.equal(nomeOperacao('D0000010000', '4061', 'DESTAQUES', 'COMISSAO DE SERVICOS DE INFRA DO SENADO FEDERAL', 2025),
    'APOIO A COMISSAO DE INFRAESTRUTURA DO SENADO');
  assert.equal(nomeOperacao('D0000010000', '4061', 'DESTAQUES', 'RESSARCIMENTO SEM EVENTO', 2025), 'DESTAQUES');
});

test('mesma operação numa linha só: Ágata Amazônia → Ocidental; Programa Calha Norte → Calha Norte', () => {
  assert.equal(nomeCanonico('OP AGATA AMAZONIA 2025'), nomeCanonico('OP AGATA AMAZONIA OCIDENTAL'));
  assert.equal(nomeCanonico('PROGRAMA CALHA NORTE.'), nomeCanonico('CALHA NORTE'));
  assert.equal(nomeCanonico('OP CATRIMANI II'), 'CATRIMANI II');
  assert.notEqual(nomeCanonico('OP AGATA ORIENTAL'), nomeCanonico('OP AGATA AMAZONIA OCIDENTAL'));
});
