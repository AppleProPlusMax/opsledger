import * as echarts from 'echarts/core';
import { LineChart } from 'echarts/charts';
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';

echarts.use([LineChart, GridComponent, TooltipComponent, LegendComponent, CanvasRenderer]);

export { echarts };
export type ChartInstance = ReturnType<typeof echarts.init>;

/** Smooth gradient-filled line series used across monitoring charts. */
export function areaSeries(name: string, color: string, data: number[]) {
  return {
    name,
    type: 'line' as const,
    smooth: true,
    showSymbol: false,
    data,
    lineStyle: { width: 2.5, color },
    itemStyle: { color },
    areaStyle: {
      color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
        { offset: 0, color: color + '38' },
        { offset: 1, color: color + '00' }
      ])
    }
  };
}

/** Shared modern base option (tooltip / legend / axes styling). */
export function baseChartOption(labels: string[], legend: string[], yFormatter?: string) {
  return {
    textStyle: { fontFamily: 'inherit' },
    tooltip: {
      trigger: 'axis' as const,
      confine: true,
      backgroundColor: 'rgba(15,23,42,0.92)',
      borderWidth: 0,
      padding: [8, 12],
      textStyle: { color: '#fff', fontSize: 12 },
      axisPointer: { type: 'line' as const, lineStyle: { color: '#c7d2fe' } }
    },
    legend: {
      data: legend,
      top: 0,
      right: 0,
      icon: 'roundRect',
      itemWidth: 10,
      itemHeight: 10,
      textStyle: { color: '#64748b', fontSize: 12 }
    },
    grid: { top: 36, left: 42, right: 10, bottom: 24, containLabel: false },
    xAxis: {
      type: 'category' as const,
      data: labels,
      boundaryGap: false,
      axisLine: { lineStyle: { color: '#e2e8f0' } },
      axisTick: { show: false },
      axisLabel: { color: '#94a3b8', fontSize: 11, hideOverlap: true }
    },
    yAxis: {
      type: 'value' as const,
      axisLabel: { color: '#94a3b8', fontSize: 11, ...(yFormatter ? { formatter: yFormatter } : {}) },
      splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' as const } }
    }
  };
}

/** Bind container ResizeObserver + window resize fallback, returning cleanup fn. */
export function bindChartResize(el: HTMLElement | null, getChart: () => ChartInstance | null): () => void {
  let rafId = 0;
  const trigger = () => {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(() => {
      getChart()?.resize();
    });
  };

  let ro: ResizeObserver | null = null;
  if (el && typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(trigger);
    ro.observe(el);
  }
  window.addEventListener('resize', trigger);

  return () => {
    if (rafId) cancelAnimationFrame(rafId);
    ro?.disconnect();
    window.removeEventListener('resize', trigger);
  };
}
