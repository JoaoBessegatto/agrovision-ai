import type { AreaManejo } from './area-manejo';
import type { DesempenhoRebanho } from '../../desempenho/models/desempenho';

export const PESO_UNIDADE_ANIMAL_KG = 450;

export function analisarPastagens(areas: AreaManejo[], rebanhos: DesempenhoRebanho[] = []) {
  const porRebanho = new Map(rebanhos.map((rebanho) => [rebanho.rebanhoId, rebanho]));
  const piquetes = areas
    .filter((area) => area.tipo === 'PASTO')
    .map((area) => {
      const areaHa =
        Number.isFinite(area.areaCalculadaHa) && area.areaCalculadaHa > 0
          ? area.areaCalculadaHa
          : null;
      const animais = area.indicadores.animaisAtivos;
      const peso = area.indicadores.pesoVivoTotalKg;
      const pesoTotalKg =
        animais === 0 ? 0 : peso !== null && Number.isFinite(peso) && peso > 0 ? peso : null;
      const rebanho = area.rebanhoId ? porRebanho.get(area.rebanhoId) : undefined;
      const animaisComGmd = rebanho?.animaisComGmd ?? 0;
      const gmd = rebanho?.gmdMedioKgDia;
      const gmdKgDia =
        animaisComGmd > 0 && typeof gmd === 'number' && Number.isFinite(gmd) ? gmd : null;
      return {
        id: area.id,
        nome: area.nome,
        rebanhoId: area.rebanhoId,
        rebanhoNome: area.rebanhoNome,
        areaHa,
        animais,
        pesoTotalKg,
        cabecasPorHa: areaHa !== null ? animais / areaHa : null,
        uaPorHa:
          areaHa !== null && pesoTotalKg !== null
            ? pesoTotalKg / PESO_UNIDADE_ANIMAL_KG / areaHa
            : null,
        gmdKgDia,
        animaisComGmd,
        coberturaGmd: rebanho?.coberturaGmdPercentual ?? null,
        // Considera somente a amostra pesada; não extrapola para o restante do lote.
        ganhoPorHaDia:
          areaHa !== null && gmdKgDia !== null ? (gmdKgDia * animaisComGmd) / areaHa : null,
      };
    });
  const areaTotalHa = piquetes.reduce((soma, item) => soma + (item.areaHa ?? 0), 0);
  const animais = piquetes.reduce((soma, item) => soma + item.animais, 0);
  const pesoTotalKg = piquetes.reduce((soma, item) => soma + (item.pesoTotalKg ?? 0), 0);
  const areasValidas = piquetes.every((item) => item.areaHa !== null);
  const pesosValidos = piquetes.every((item) => item.pesoTotalKg !== null);
  return {
    piquetes,
    areaTotalHa,
    animais,
    ocupados: piquetes.filter((item) => item.animais > 0).length,
    semAnimais: piquetes.filter((item) => item.animais === 0).length,
    areaSemAnimaisHa: piquetes
      .filter((item) => item.animais === 0)
      .reduce((soma, item) => soma + (item.areaHa ?? 0), 0),
    uaPorHa:
      areaTotalHa > 0 && areasValidas && pesosValidos
        ? pesoTotalKg / PESO_UNIDADE_ANIMAL_KG / areaTotalHa
        : null,
    cabecasPorHa: areaTotalHa > 0 && areasValidas ? animais / areaTotalHa : null,
  };
}

export type AnalisePiquete = ReturnType<typeof analisarPastagens>['piquetes'][number];
