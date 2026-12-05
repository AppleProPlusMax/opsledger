import * as echarts from 'echarts';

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
      trigger: 'axis',
      backgroundColor: 'rgba(15,23,42,0.92)',
      borderWidth: 0,
      padding: [8, 12],
      textStyle: { color: '#fff', fontSize: 12 },
      axisPointer: { type: 'line', lineStyle: { color: '#c7d2fe' } }
    },
    legend: {
      data: legend,
      top: 0,
      right: 0,
      icon: 'roundRect',
      itemWidth: 10,
      itemHeight: 10,
      textStyle: { color: '#64748b' }
    },
    grid: { top: 36, left: 48, right: 12, bottom: 24 },
    xAxis: {
      type: 'category',
      data: labels,
      boundaryGap: false,
      axisLine: { lineStyle: { color: '#e2e8f0' } },
      axisTick: { show: false },
      axisLabel: { color: '#94a3b8' }
    },
    yAxis: {
      type: 'value',
      axisLabel: { color: '#94a3b8', ...(yFormatter ? { formatter: yFormatter } : {}) },
      splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } }
    }
  };
}
