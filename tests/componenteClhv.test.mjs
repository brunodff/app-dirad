// Testes do componente do CLHV no Comparativo. Dados fictícios.
// Rodar na pasta do app:  npm test   (Node 22.18+ lê o .ts direto)

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chegadasDoRelatorio, classificarPassagens, componenteDe, pistaDaDescricao } from '../app/lib/componenteClhv.ts';

test('a descrição diz o componente; a ND separa suprimento de manutenção', () => {
  assert.equal(pistaDaDescricao('COMBUST. AVC - RESSARCIM P/ CUSTEAR DESPESAS - ZIDA 41'), 'COMB');
  assert.equal(pistaDaDescricao('ATENDER DESP MAT CONS CLHV (COMB) - OP ZIDA 41'), 'COMB');
  assert.equal(pistaDaDescricao('SUP/MANUT. AVC - RESSARCIM P/ CUSTEAR DESPESAS'), 'SUPMN');
  assert.equal(pistaDaDescricao('ATENDER DESPESAS SVC - CLHV (SUP/MN) - OP CATRIMANI II'), 'SUPMN');
  assert.equal(pistaDaDescricao('SVC DE TERC LOG - RESSARCIM P/ CUSTEAR DESPESAS - CLHV'), 'SERV');
  assert.equal(pistaDaDescricao('SUPRIMENTOS, LUBRIFICANTES E COMBUSTIVEIS PARA AERONAVES'), 'AMBOS');
  assert.equal(pistaDaDescricao('ANULACAO P/ ATENDER DESP MAT CONS GOTA TED 56/2024'), null);
  assert.equal(componenteDe('SUPMN', '339030'), 'suprimento');
  assert.equal(componenteDe('SUPMN', '339039'), 'manutencao');
  assert.equal(componenteDe(null, '339030'), 'sem');
});

const DIREF = '120002';
const perna = (p) => ({ ano: 2026, nc: '2026NC000001', pi_cod: 'PI1', ug_exec_cod: '120071', ug_resp_cod: '120071', nd_cod: '339030', valor: 0, descricao: '', ...p });
const chave = () => 'OP TESTE';

test('chegada: perna da DIREF (−) e entrada na UG executora (+) com a mesma UGR', () => {
  const ch = chegadasDoRelatorio([
    perna({ nc: '2026NC000010', ug_exec_cod: DIREF, valor: -100 }),
    perna({ nc: '2026NC000010', valor: 100, descricao: 'COMBUST AVC - RESSARC' }),
    perna({ nc: '2026NC000011', valor: 50 }), // sem perna da DIREF: não é chegada
  ], ['120071', '120038'], chave);
  assert.deepEqual(ch.map((c) => [c.nc, c.valor, c.ugr]), [['2026NC000010', 100, '120071']]);
});

test('a passagem do COMAE pega o componente e a ND da chegada de mesmo valor (troca de QDD no caminho)', () => {
  const chegadas = chegadasDoRelatorio([
    perna({ nc: '2026NC000020', ug_exec_cod: DIREF, valor: -300, nd_cod: '339030' }),
    perna({ nc: '2026NC000020', valor: 300, nd_cod: '339030', descricao: 'COMBUST AVC' }),
    perna({ nc: '2026NC000021', ug_exec_cod: DIREF, valor: -200, ug_resp_cod: '120038', nd_cod: '339030' }),
    perna({ nc: '2026NC000021', valor: 200, ug_resp_cod: '120038', nd_cod: '339030', descricao: 'SUP/MANUT AVC' }),
  ], ['120071', '120038'], chave);
  const base = { ano: 2026, chave: 'OP TESTE', pi: '', descricao: 'ANULACAO P/ ATENDER DESP SVC' };
  const r = classificarPassagens([
    { ...base, ugr: '120071', nd: '339039', valor: 300 }, // saiu em 339039, chegou em 339030 como combustível
    { ...base, ugr: '120038', nd: '339030', valor: 200 }, // SUP/MANUT em 339030 = suprimento
    { ...base, ugr: '120071', nd: '339039', valor: 300 }, // a chegada já foi usada: vale a própria descrição (SVC)
    { ...base, ugr: '120071', nd: '339030', valor: 999, descricao: 'ANULACAO P/ SEMANA DA PATRIA' },
  ], chegadas);
  assert.deepEqual(r.map((x) => [x.componente, x.chegada?.nc ?? null]), [
    ['combustivel', '2026NC000020'],
    ['suprimento', '2026NC000021'],
    ['manutencao', null],
    ['sem', null],
  ]);
});
