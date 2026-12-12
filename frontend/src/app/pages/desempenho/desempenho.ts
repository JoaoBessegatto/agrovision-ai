import { Component, computed, effect, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { NgxEchartsDirective } from 'ngx-echarts';
import { EChartsCoreOption } from 'echarts/core';
import { catchError, finalize, forkJoin, of } from 'rxjs';
import { FazendaContextService } from '../../core/fazenda/services/fazenda-context.service';
import { DesempenhoService } from '../../core/desempenho/services/desempenho.service';
import { DesempenhoFazenda } from '../../core/desempenho/models/desempenho';
import { AreaManejoService } from '../../core/area-manejo/services/area-manejo.service';
import { ResumoAreasManejo } from '../../core/area-manejo/models/area-manejo';
import { analisarPastagens } from '../../core/area-manejo/models/analise-pastagens';

@Component({
  selector: 'app-desempenho',
  standalone: true,
  imports: [DecimalPipe, DatePipe, RouterLink, MatIconModule, NgxEchartsDirective],
  templateUrl: './desempenho.html',
  styleUrl: './desempenho.scss',
})
export class Desempenho {
  private readonly desempenhoService = inject(DesempenhoService);
  private readonly areaService = inject(AreaManejoService);
  readonly fazendaContext = inject(FazendaContextService);
  readonly dados = signal<DesempenhoFazenda | null>(null);
  readonly areas = signal<ResumoAreasManejo | null>(null);
  readonly loading = signal(false);
  readonly erroDesempenho = signal('');
  readonly erroPastagens = signal('');
  readonly metrica = signal<'LOTACAO' | 'GANHO_AREA'>('LOTACAO');
  readonly rebanhoSelecionadoId = signal('');
  private readonly recarga = signal(0);

  readonly pastagens = computed(() => {
    const areas = this.areas();
    return areas ? analisarPastagens(areas.areas, this.dados()?.rebanhos) : null;
  });
  readonly piquetesOrdenados = computed(() => {
    const campo = this.metrica() === 'LOTACAO' ? 'uaPorHa' : 'ganhoPorHaDia';
    return [...(this.pastagens()?.piquetes ?? [])].sort((a, b) => {
      const x = a[campo],
        y = b[campo];
      if (x === null && y === null) return a.nome.localeCompare(b.nome, 'pt-BR');
      if (x === null) return 1;
      if (y === null) return -1;
      return y - x || a.nome.localeCompare(b.nome, 'pt-BR');
    });
  });
  readonly piquetesNoGrafico = computed(() =>
    this.piquetesOrdenados().filter(
      (item) => (this.metrica() === 'LOTACAO' ? item.uaPorHa : item.ganhoPorHaDia) !== null,
    ),
  );
  readonly alturaGraficoPastos = computed(() =>
    Math.max(260, this.piquetesNoGrafico().length * 42 + 65),
  );
  readonly rebanhosComGmd = computed(() =>
    [...(this.dados()?.rebanhos ?? [])]
      .filter((item) => item.gmdMedioKgDia !== null && item.animaisComGmd > 0)
      .sort((a, b) => b.gmdMedioKgDia! - a.gmdMedioKgDia!),
  );
  readonly rebanhoProjecao = computed(
    () =>
      this.dados()?.rebanhos.find((item) => item.rebanhoId === this.rebanhoSelecionadoId()) ??
      this.dados()?.rebanhos[0] ??
      null,
  );
  readonly temProjecao = computed(() => this.rebanhoProjecao()?.pesoProjetado90DiasKg != null);
  readonly rebanhosSemPasto = computed(() => {
    if (!this.areas() || !this.dados()) return null;
    const associados = new Set(this.pastagens()?.piquetes.map((item) => item.rebanhoId));
    return this.dados()!.rebanhos.filter(
      (item) => item.animaisAtivos > 0 && !associados.has(item.rebanhoId),
    ).length;
  });
  readonly graficoPastos = computed<EChartsCoreOption>(() => {
    const ganho = this.metrica() === 'GANHO_AREA';
    return this.graficoBarras(
      this.piquetesNoGrafico().map((item) => item.nome),
      this.piquetesNoGrafico().map((item) => (ganho ? item.ganhoPorHaDia! : item.uaPorHa!)),
      ganho ? 'kg/ha/dia' : 'UA/ha',
    );
  });
  readonly graficoGmd = computed<EChartsCoreOption>(() =>
    this.graficoBarras(
      this.rebanhosComGmd().map((item) => item.nome),
      this.rebanhosComGmd().map((item) => item.gmdMedioKgDia!),
      'kg/dia',
    ),
  );
  readonly graficoProjecao = computed<EChartsCoreOption>(() => {
    const item = this.rebanhoProjecao();
    if (!item) return {};
    return {
      tooltip: {
        trigger: 'axis',
        renderMode: 'richText',
        valueFormatter: (value: number) => `${this.numero(value)} kg`,
      },
      grid: { top: 30, right: 22, bottom: 35, left: 12, containLabel: true },
      xAxis: {
        type: 'category',
        data: ['Atual', '+30 dias', '+60 dias', '+90 dias'],
        axisTick: { show: false },
      },
      yAxis: {
        type: 'value',
        scale: true,
        axisLabel: { formatter: '{value} kg' },
        splitLine: { lineStyle: { color: '#edf1ee' } },
      },
      series: [
        {
          type: 'line',
          name: 'Peso médio estimado',
          data: [
            item.pesoMedioAtualKg,
            item.pesoProjetado30DiasKg,
            item.pesoProjetado60DiasKg,
            item.pesoProjetado90DiasKg,
          ],
          connectNulls: false,
          symbolSize: 9,
          lineStyle: { color: '#3b7860', width: 2, type: 'dashed' },
          itemStyle: { color: '#3b7860' },
        },
      ],
    };
  });

  constructor() {
    effect((onCleanup) => {
      const fazendaId = this.fazendaContext.fazendaAtivaId();
      this.recarga();
      this.dados.set(null);
      this.areas.set(null);
      this.erroDesempenho.set('');
      this.erroPastagens.set('');
      this.rebanhoSelecionadoId.set('');
      if (!fazendaId) {
        this.loading.set(false);
        return;
      }
      this.loading.set(true);
      const subscription = forkJoin({
        desempenho: this.desempenhoService.buscarPorFazenda(fazendaId).pipe(
          catchError(() => {
            if (this.fazendaContext.fazendaAtivaId() === fazendaId)
              this.erroDesempenho.set(
                'Não foi possível carregar as pesagens e os indicadores de ganho.',
              );
            return of(null);
          }),
        ),
        areas: this.areaService.listarResumo(fazendaId).pipe(
          catchError(() => {
            if (this.fazendaContext.fazendaAtivaId() === fazendaId)
              this.erroPastagens.set(
                'Dados de pastagem indisponíveis. Confira a delimitação da fazenda em Gestão da fazenda e tente novamente.',
              );
            return of(null);
          }),
        ),
      })
        .pipe(
          finalize(() => {
            if (this.fazendaContext.fazendaAtivaId() === fazendaId) this.loading.set(false);
          }),
        )
        .subscribe((response) => {
          if (this.fazendaContext.fazendaAtivaId() !== fazendaId) return;
          this.dados.set(response.desempenho);
          this.areas.set(response.areas);
        });
      onCleanup(() => subscription.unsubscribe());
    });
  }
  atualizar(): void {
    this.recarga.update((value) => value + 1);
  }
  selecionarRebanho(event: Event): void {
    this.rebanhoSelecionadoId.set((event.target as HTMLSelectElement).value);
  }
  numero(value: number | null): string {
    return value === null
      ? '—'
      : new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(value);
  }
  private graficoBarras(nomes: string[], valores: number[], unidade: string): EChartsCoreOption {
    return {
      tooltip: {
        trigger: 'axis',
        renderMode: 'richText',
        axisPointer: { type: 'shadow' },
        valueFormatter: (value: number) => `${this.numero(value)} ${unidade}`,
      },
      grid: { top: 10, right: 70, bottom: 35, left: 12, containLabel: true },
      xAxis: {
        type: 'value',
        name: unidade,
        nameLocation: 'middle',
        nameGap: 25,
        splitLine: { lineStyle: { color: '#edf1ee' } },
      },
      yAxis: {
        type: 'category',
        inverse: true,
        data: nomes,
        axisTick: { show: false },
        axisLine: { show: false },
        axisLabel: { width: 110, overflow: 'truncate', color: '#405247' },
      },
      series: [
        {
          type: 'bar',
          name: unidade,
          barMaxWidth: 22,
          data: valores.map((value) => ({
            value,
            itemStyle: { color: value < 0 ? '#a95741' : '#337552', borderRadius: 3 },
          })),
          label: {
            show: true,
            position: 'right',
            color: '#405247',
            formatter: (params: { value: number }) => this.numero(params.value),
          },
        },
      ],
    };
  }
}
