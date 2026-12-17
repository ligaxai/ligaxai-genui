'use client';

/**
 * The chart engine, imported only when a chart first appears (`chart.tsx` lazy-loads this module).
 *
 * `echarts/core` with exactly the charts and components the spec can ask for, not the whole library:
 * `CHART_KINDS` names ten kinds that need five chart types, and a chat page should not download maps,
 * candlesticks and 3D for them.
 */

import ReactEChartsCore from 'echarts-for-react/lib/core';
import {
  BarChart,
  FunnelChart,
  GaugeChart,
  LineChart,
  PieChart,
  ScatterChart,
} from 'echarts/charts';
import {
  GridComponent,
  LegendComponent,
  MarkAreaComponent,
  MarkLineComponent,
  MarkPointComponent,
  TitleComponent,
  TooltipComponent,
} from 'echarts/components';
import * as echarts from 'echarts/core';
import { SVGRenderer } from 'echarts/renderers';

echarts.use([
  BarChart,
  LineChart,
  PieChart,
  ScatterChart,
  FunnelChart,
  GaugeChart,
  GridComponent,
  LegendComponent,
  // Reference bands, threshold lines and event markers (`bands`, `lines`, `marks`).
  MarkAreaComponent,
  MarkLineComponent,
  MarkPointComponent,
  TitleComponent,
  TooltipComponent,
  SVGRenderer,
]);

export default function ChartEngine({
  option,
  height,
}: {
  option: Record<string, unknown>;
  height: number;
}) {
  return (
    <ReactEChartsCore
      echarts={echarts}
      option={option}
      notMerge
      style={{ height, width: '100%' }}
      opts={{ renderer: 'svg' }}
    />
  );
}
