// Testes da visão das unidades (crédito direto às OM e movimentações). Dados fictícios.
// Rodar na pasta do app:  npm test   (Node 22.18+ lê o .ts direto)

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcularVisaoUnidades, ehFonteExterna } from '../app/lib/visaoUnidades.ts';

const perna = (p) => ({
  operacao: 'OP TESTE', nc: '2026NC000001', data: '2026-03-10', valor: 0, ug_resp_cod: '120200', ug_resp_nome: 'BASE AEREA FICTICIA',
  ug_exec_cod: '120200', ug_exec_nome: 'BASE AEREA FICTICIA', nd_cod: '339030', tipo_calculado: 'IGNORADO', descricao: '',
  origem_cod: '120002', origem_nome: 'DIRETORIA DE ECON E FINANCAS DA AERONAUTICA', ...p,
});
const DIREF = { ug_exec_cod: '120002', ug_exec_nome: 'DIRETORIA DE ECON E FINANCAS DA AERONAUTICA' };
const direto = (v) => v.itens.filter((i) => i.tipo === 'entrada').map((i) => [i.origem, i.valor]);

test('perna da DIREF com UGR de fora da FAB é fonte externa; com UGR da FAB, não', () => {
  assert.equal(ehFonteExterna({ ...DIREF, ug_resp_cod: '530012' }), true);
  assert.equal(ehFonteExterna({ ...DIREF, ug_resp_cod: '120624' }), false);
  assert.equal(ehFonteExterna({ ug_exec_cod: '120071', ug_exec_nome: 'CENTRO LOGISTICO', ug_resp_cod: '530012' }), false);
});

test('MAFFS: o que o órgão repassa ao COMAE não vira crédito direto às OM; o que vai ao CELOG vira', () => {
  const ext = { ...DIREF, ug_resp_cod: '530012', ug_resp_nome: 'DEFESA CIVIL' };
  const v = calcularVisaoUnidades([
    // a Defesa Civil põe 150 na DIREF (pelo MD)
    perna({ ...ext, nc: '2026NC003009', valor: 100, origem_cod: '110407', origem_nome: 'MINISTERIO DA DEFESA' }),
    perna({ ...ext, nc: '2026NC003008', valor: 50, nd_cod: '339015', origem_cod: '110407', origem_nome: 'MINISTERIO DA DEFESA' }),
    // a DIREF repassa 100 ao CELOG ...
    perna({ ...ext, nc: '2026NC014281', valor: -100 }),
    perna({ nc: '2026NC014281', valor: 100, ug_exec_cod: '120071', ug_exec_nome: 'CENTRO LOGISTICO', ug_resp_cod: '120071', tipo_calculado: 'RECEBIDO_UNIDADES' }),
    // ... e 50 ao COMAE (no GAP-DF, UGR COMAE)
    perna({ ...ext, nc: '2026NC014280', valor: -50, nd_cod: '339015' }),
    perna({ nc: '2026NC014280', valor: 50, nd_cod: '339015', ug_exec_cod: '120625', ug_resp_cod: '120115', tipo_calculado: 'RECEBIDO' }),
  ]).get('OP TESTE');
  assert.equal(v.atual, 100, 'o crédito atual nas unidades é só o do CELOG');
  assert.deepEqual(direto(v), [['MINISTERIO DA DEFESA', 100]], 'origem: quem pôs o crédito na DIREF');
});

test('destaque do Exército repassado pela DIREF mantém a origem "Exército (destaque)" e conta uma vez', () => {
  const ext = { ...DIREF, ug_resp_cod: '110407', ug_resp_nome: 'MD' };
  const v = calcularVisaoUnidades([
    perna({ ...ext, nc: '2026NC002910', valor: 80, origem_cod: '160087', origem_nome: 'ESTADO-MAIOR DO EXERCITO' }),
    perna({ ...ext, nc: '2026NC002912', valor: -80, origem_cod: '160087', origem_nome: 'ESTADO-MAIOR DO EXERCITO' }),
    perna({ ...ext, nc: '2026NC002913', valor: 80, origem_cod: '160087', origem_nome: 'ESTADO-MAIOR DO EXERCITO' }),
    perna({ ...ext, nc: '2026NC007198', valor: -80 }),
    perna({ nc: '2026NC007198', valor: 80, ug_exec_cod: '120071', ug_resp_cod: '120068', tipo_calculado: 'RECEBIDO_UNIDADES' }),
  ]).get('OP TESTE');
  assert.equal(v.atual, 80);
  assert.deepEqual(direto(v), [['Exército (destaque)', 80]]);
});

test('descentralização do COMAE em duas NCs (anulação no GAP-DF e NC da DIREF à OM) não é crédito direto', () => {
  const v = calcularVisaoUnidades([
    perna({ nc: '2026NC000010', valor: -30, ug_exec_cod: '120625', ug_resp_cod: '120115', tipo_calculado: 'DESCENTRALIZADO' }),
    perna({ ...DIREF, nc: '2026NC000010', valor: 30, ug_resp_cod: '120624' }),
    perna({ ...DIREF, nc: '2026NC000011', valor: -30, ug_resp_cod: '120624' }),
    perna({ nc: '2026NC000011', valor: 30, ug_exec_cod: '120624', ug_resp_cod: '120624' }),
  ]).get('OP TESTE');
  assert.equal(v.atual, 30);
  assert.deepEqual(v.itens, []);
});
