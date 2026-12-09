// Solo los gráficos y componentes que usan DataChart y SalesChart, para que Rollup descarte el resto.
import * as echarts from 'echarts/core';
import { LineChart, BarChart, PieChart, GaugeChart, ScatterChart, CustomChart } from 'echarts/charts';
import {
  GridComponent, TooltipComponent, LegendComponent, TitleComponent,
  MarkLineComponent, MarkAreaComponent, MarkPointComponent,
  VisualMapContinuousComponent, GraphicComponent, AxisPointerComponent,
} from 'echarts/components';
import { LabelLayout } from 'echarts/features';
import { CanvasRenderer } from 'echarts/renderers';

echarts.use([
  LineChart, BarChart, PieChart, GaugeChart, ScatterChart, CustomChart,
  GridComponent, TooltipComponent, LegendComponent, TitleComponent,
  MarkLineComponent, MarkAreaComponent, MarkPointComponent,
  VisualMapContinuousComponent, GraphicComponent, AxisPointerComponent,
  LabelLayout, CanvasRenderer,
]);

export default echarts;
