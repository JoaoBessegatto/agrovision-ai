import { describe, expect, it } from 'vitest';
import { analisarPastagens } from './analise-pastagens';
import type { AreaManejo } from './area-manejo';
import type { DesempenhoRebanho } from '../../desempenho/models/desempenho';

function pasto(id: string, hectares: number, animais: number, peso: number | null): AreaManejo {
  return {
    id,
    nome: id,
    fazendaId: 'fazenda',
    descricao: null,
    tipo: 'PASTO',
    geometry: { type: 'Polygon', coordinates: [] },
    areaCalculadaHa: hectares,
    rebanhoId: id,
    rebanhoNome: id,
    criadoEm: '',
    atualizadoEm: '',
    indicadores: {
      animaisAtivos: animais,
      pesoVivoTotalKg: peso,
      pesoMedioKg: null,
      unidadesAnimais: null,
      cabecasPorHa: null,
      uaPorHa: null,
      pesoVivoPorHaKg: null,
      metrosQuadradosPorCabeca: null,
      capacidadeMaximaCabecas: null,
      ocupacaoPercentual: null,
      vagasDisponiveis: null,
      excedenteCabecas: null,
      statusConfinamento: null,
    },
  };
}

function rebanho(
  id: string,
  gmd: number | null,
  comGmd: number,
  ativos = comGmd,
): DesempenhoRebanho {
  return {
    rebanhoId: id,
    nome: id,
    animaisAtivos: ativos,
    animaisComGmd: comGmd,
    coberturaGmdPercentual: ativos > 0 ? (comGmd / ativos) * 100 : 0,
    pesoMedioAtualKg: null,
    gmdMedioKgDia: gmd,
    pesoProjetado30DiasKg: null,
    pesoProjetado60DiasKg: null,
    pesoProjetado90DiasKg: null,
    melhorGmdKgDia: null,
    piorGmdKgDia: null,
    animaisEmPerda: 0,
    animaisComGmdBaixo: 0,
    animaisSemPesagemRecente: 0,
  };
}

describe('análise de pastagens', () => {
  it('pondera a lotação pela área, inclui pasto vazio e exclui confinamento', () => {
    const resultado = analisarPastagens([
      pasto('A', 10, 20, 9000),
      pasto('B', 30, 30, 13500),
      pasto('vazio', 10, 0, null),
      { ...pasto('curral', 1, 100, 45000), tipo: 'CONFINAMENTO' },
    ]);
    expect(resultado).toMatchObject({
      areaTotalHa: 50,
      animais: 50,
      ocupados: 2,
      semAnimais: 1,
      areaSemAnimaisHa: 10,
      uaPorHa: 1,
      cabecasPorHa: 1,
    });
    expect(resultado.piquetes.map((item) => item.uaPorHa)).toEqual([2, 1, 0]);
  });

  it('diferencia ausência de piquetes de uma pastagem mapeada sem animais', () => {
    expect(analisarPastagens([]).uaPorHa).toBeNull();
    const vazio = analisarPastagens([pasto('vazio', 5, 0, null)]);
    expect(vazio.uaPorHa).toBe(0);
    expect(vazio.cabecasPorHa).toBe(0);
    expect(vazio.piquetes[0].ganhoPorHaDia).toBeNull();
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])(
    'não divide por uma área inválida (%s)',
    (area) => {
      const resultado = analisarPastagens([pasto('inválido', area, 10, 4500)]);
      expect(resultado.uaPorHa).toBeNull();
      expect(resultado.cabecasPorHa).toBeNull();
      expect(resultado.piquetes[0]).toMatchObject({
        areaHa: null,
        uaPorHa: null,
        cabecasPorHa: null,
        ganhoPorHaDia: null,
      });
    },
  );

  it('não subestima a lotação quando um lote ocupado não possui peso válido', () => {
    const resultado = analisarPastagens([
      pasto('A', 10, 20, 9000),
      pasto('sem peso', 10, 10, null),
    ]);
    expect(resultado.uaPorHa).toBeNull();
    expect(resultado.cabecasPorHa).toBe(1.5);
    expect(resultado.piquetes[1].uaPorHa).toBeNull();
  });

  it('relaciona o rebanho pelo ID e estima ganho somente da amostra com GMD', () => {
    const resultado = analisarPastagens(
      [pasto('A', 10, 20, 9000)],
      [rebanho('outro', 9, 100), rebanho('A', 1, 10, 20)],
    ).piquetes[0];
    expect(resultado).toMatchObject({
      ganhoPorHaDia: 1,
      animaisComGmd: 10,
      coberturaGmd: 50,
      gmdKgDia: 1,
    });
  });

  it('preserva perda de peso e ganho igual a zero como resultados válidos', () => {
    const resultado = analisarPastagens(
      [pasto('perda', 30, 30, 13500), pasto('estável', 10, 10, 4500)],
      [rebanho('perda', -0.2, 30), rebanho('estável', 0, 10)],
    );
    expect(resultado.piquetes[0].ganhoPorHaDia).toBeCloseTo(-0.2);
    expect(resultado.piquetes[1].ganhoPorHaDia).toBe(0);
  });

  it('mantém a lotação disponível sem os dados de desempenho e não inventa ganho', () => {
    const semDesempenho = analisarPastagens([pasto('A', 10, 20, 9000)]).piquetes[0];
    const semAmostra = analisarPastagens([pasto('A', 10, 20, 9000)], [rebanho('A', 0, 0, 20)])
      .piquetes[0];
    expect(semDesempenho.uaPorHa).toBe(2);
    expect(semDesempenho.ganhoPorHaDia).toBeNull();
    expect(semAmostra.ganhoPorHaDia).toBeNull();
  });
});
