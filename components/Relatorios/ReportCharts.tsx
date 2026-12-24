import React from 'react';
import {
  Bar,
  BarChart as RechartsBarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart as RechartsPieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, PieChart as PieChartIcon, ShieldAlert, TrendingUp } from 'lucide-react';
import {
  AchadosReport,
  ArmariosReport,
  DistributionSlice,
  InspecoesReport,
} from '../../utils/reports/aggregate';
import { formatMonthLong } from '../../utils/reports/period';
import { ChartCard, ChartEmptyState } from './ReportSection';

const ChartTooltip: React.FC<any> = ({ active, payload, label }) => {
  if (!active || !payload || payload.length === 0) return null;

  const fullLabel = payload[0]?.payload?.fullLabel;
  const title = fullLabel || (label !== undefined && label !== null ? String(label) : '');

  return (
    <div className="bg-white/95 backdrop-blur-sm rounded-xl border border-gray-100 shadow-lg px-3 py-2.5 text-xs">
      {title && <p className="font-bold text-gray-700 mb-1.5">{title}</p>}
      <div className="space-y-1">
        {payload.map((entry: any, index: number) => {
          const color = entry.payload?.color || entry.color || entry.fill || '#309B41';
          return (
            <div key={`${entry.name || 'item'}-${index}`} className="flex items-center justify-between gap-5">
              <span className="flex items-center gap-1.5 text-gray-500 font-medium">
                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
                {entry.name}
              </span>
              <span className="font-black text-gray-800">{entry.value}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const CHART_MARGIN = { top: 8, right: 8, left: -12, bottom: 0 };

interface DistributionDonutProps {
  slices: DistributionSlice[];
  total: number;
  centerLabel: string;
  emptyTitle: string;
  emptyDescription?: string;
}

const DistributionDonut: React.FC<DistributionDonutProps> = ({
  slices,
  total,
  centerLabel,
  emptyTitle,
  emptyDescription,
}) => {
  if (total <= 0) {
    return <ChartEmptyState title={emptyTitle} description={emptyDescription} />;
  }

  const pieSlices = slices.filter(slice => slice.value > 0);

  return (
    <div>
      <div className="relative h-56 sm:h-60 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <RechartsPieChart>
            <Pie
              data={pieSlices}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius="60%"
              outerRadius="84%"
              paddingAngle={2}
              stroke="#FFFFFF"
              strokeWidth={2}
            >
              {pieSlices.map(slice => (
                <Cell key={slice.key} fill={slice.color} />
              ))}
            </Pie>
            <Tooltip content={<ChartTooltip />} />
          </RechartsPieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[10px] font-bold uppercase tracking-widest text-gray-400">{centerLabel}</span>
          <span className="text-2xl sm:text-3xl font-black text-gray-800 leading-tight">{total}</span>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2">
        {slices.map(slice => {
          const percent = total > 0 ? Math.round((slice.value / total) * 100) : 0;
          return (
            <div key={slice.key} className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: slice.color }} />
                <span className="truncate font-medium text-gray-600">{slice.name}</span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="font-black text-gray-800">{slice.value}</span>
                <span className="text-gray-400 w-9 text-right">{percent}%</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface AchadosChartsProps {
  data: AchadosReport;
}

export const AchadosCharts: React.FC<AchadosChartsProps> = ({ data }) => {
  const monthlyData = data.monthly.map(point => ({
    ...point,
    fullLabel: formatMonthLong(point.month),
  }));
  const hasMonthlyActivity = monthlyData.some(point => point.registered > 0 || point.returned > 0);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
      <ChartCard
        title="Entregues x Pendentes/Guardados"
        subtitle="Situação atual dos itens cadastrados no período."
        icon={<PieChartIcon size={17} className="text-ifrn-green" />}
      >
        <DistributionDonut
          slices={data.statusDistribution}
          total={data.totalRegistered}
          centerLabel="Cadastrados"
          emptyTitle="Nenhum item cadastrado no período"
          emptyDescription="Não há itens registrados dentro do período selecionado."
        />
        {data.totalRegistered > 0 && (
          <p className="text-[11px] text-gray-400 mt-4 leading-relaxed">
            Itens cadastrados antes do período e devolvidos nele aparecem apenas na evolução mensal.
          </p>
        )}
      </ChartCard>

      <ChartCard
        title="Evolução mensal"
        subtitle="Itens registrados x itens devolvidos em cada mês."
        icon={<BarChart3 size={17} className="text-ifrn-green" />}
      >
        {hasMonthlyActivity ? (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <RechartsBarChart data={monthlyData} margin={CHART_MARGIN} barGap={4}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 11, fill: '#94A3B8' }}
                  interval="preserveStartEnd"
                  minTickGap={10}
                />
                <YAxis
                  allowDecimals={false}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 11, fill: '#94A3B8' }}
                  width={38}
                />
                <Tooltip content={<ChartTooltip />} cursor={{ fill: '#F8FAFC' }} />
                <Legend
                  verticalAlign="bottom"
                  iconType="circle"
                  iconSize={8}
                  wrapperStyle={{ fontSize: 12, paddingTop: 10 }}
                />
                <Bar dataKey="registered" name="Registrados" fill="#3B82F6" radius={[6, 6, 0, 0]} maxBarSize={30} />
                <Bar dataKey="returned" name="Devolvidos" fill="#309B41" radius={[6, 6, 0, 0]} maxBarSize={30} />
              </RechartsBarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <ChartEmptyState
            title="Nenhum registro no período"
            description="Ajuste o período ou atualize os dados para visualizar a evolução mensal."
          />
        )}
      </ChartCard>
    </div>
  );
};

interface ArmariosChartsProps {
  data: ArmariosReport;
}

export const ArmariosCharts: React.FC<ArmariosChartsProps> = ({ data }) => {
  const monthlyData = data.monthly.map(point => ({
    ...point,
    fullLabel: formatMonthLong(point.month),
  }));
  const hasMonthlyActivity = monthlyData.some(point => point.loans > 0 || point.returns > 0);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
      <ChartCard
        title="Distribuição atual dos armários"
        subtitle="Retrato atual dos status no escopo selecionado."
        icon={<PieChartIcon size={17} className="text-ifrn-green" />}
      >
        <DistributionDonut
          slices={data.statusDistribution}
          total={data.totalLockers}
          centerLabel="Armários"
          emptyTitle="Nenhum armário cadastrado"
          emptyDescription="Não há armários cadastrados no escopo selecionado."
        />
      </ChartCard>

      <ChartCard
        title="Movimentações por mês"
        subtitle="Empréstimos e devoluções registrados no período."
        icon={<BarChart3 size={17} className="text-ifrn-green" />}
      >
        {hasMonthlyActivity ? (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <RechartsBarChart data={monthlyData} margin={CHART_MARGIN} barGap={4}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 11, fill: '#94A3B8' }}
                  interval="preserveStartEnd"
                  minTickGap={10}
                />
                <YAxis
                  allowDecimals={false}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 11, fill: '#94A3B8' }}
                  width={38}
                />
                <Tooltip content={<ChartTooltip />} cursor={{ fill: '#F8FAFC' }} />
                <Legend
                  verticalAlign="bottom"
                  iconType="circle"
                  iconSize={8}
                  wrapperStyle={{ fontSize: 12, paddingTop: 10 }}
                />
                <Bar dataKey="loans" name="Empréstimos" fill="#F59E0B" radius={[6, 6, 0, 0]} maxBarSize={30} />
                <Bar dataKey="returns" name="Devoluções" fill="#309B41" radius={[6, 6, 0, 0]} maxBarSize={30} />
              </RechartsBarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <ChartEmptyState
            title="Nenhuma movimentação no período"
            description="Não há empréstimos ou devoluções registrados no período selecionado. Os status atuais continuam disponíveis ao lado."
          />
        )}
      </ChartCard>
    </div>
  );
};

interface InspecoesChartsProps {
  data: InspecoesReport;
}

export const InspecoesCharts: React.FC<InspecoesChartsProps> = ({ data }) => {
  const monthlyData = data.monthly.map(point => ({
    ...point,
    fullLabel: formatMonthLong(point.month),
  }));
  const hasMonthlyActivity = monthlyData.some(point => point.inspections > 0);
  const typeData = data.typeDistribution;
  const typeChartHeight = Math.max(240, Math.min(540, typeData.length * 42 + 56));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
      <ChartCard
        title="Evolução mensal das notificações"
        subtitle="Notificações de alunos registradas em cada mês."
        icon={<TrendingUp size={17} className="text-ifrn-green" />}
      >
        {hasMonthlyActivity ? (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <RechartsBarChart data={monthlyData} margin={CHART_MARGIN}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 11, fill: '#94A3B8' }}
                  interval="preserveStartEnd"
                  minTickGap={10}
                />
                <YAxis
                  allowDecimals={false}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 11, fill: '#94A3B8' }}
                  width={38}
                />
                <Tooltip content={<ChartTooltip />} cursor={{ fill: '#F8FAFC' }} />
                <Bar dataKey="inspections" name="Notificações registradas" fill="#EF4444" radius={[6, 6, 0, 0]} maxBarSize={34} />
              </RechartsBarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <ChartEmptyState
            title="Nenhuma notificação no período"
            description="Não há notificações de alunos registradas no período selecionado."
          />
        )}
      </ChartCard>

      <ChartCard
        title="Notificações por tipo"
        subtitle="Distribuição das notificações do período por tipo."
        icon={<ShieldAlert size={17} className="text-red-500" />}
      >
        {typeData.length > 0 ? (
          <div>
            <div style={{ height: typeChartHeight }} className="w-full">
              <ResponsiveContainer width="100%" height="100%">
                <RechartsBarChart
                  data={typeData}
                  layout="vertical"
                  margin={{ top: 4, right: 24, left: 4, bottom: 4 }}
                  barCategoryGap={10}
                >
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E5E7EB" />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 11, fill: '#94A3B8' }}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={122}
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    tickFormatter={(value: string) => (value.length > 19 ? `${value.slice(0, 18)}…` : value)}
                  />
                  <Tooltip content={<ChartTooltip />} cursor={{ fill: '#F8FAFC' }} />
                  <Bar dataKey="value" name="Notificações" radius={[0, 6, 6, 0]} maxBarSize={26}>
                    {typeData.map(slice => (
                      <Cell key={slice.key} fill={slice.color} />
                    ))}
                  </Bar>
                </RechartsBarChart>
              </ResponsiveContainer>
            </div>
            <p className="text-[11px] text-gray-400 mt-3 leading-relaxed">
              Uma notificação pode ter mais de um tipo; por isso a soma por tipo pode superar o total de notificações.
            </p>
          </div>
        ) : (
          <ChartEmptyState
            title="Nenhuma notificação no período"
            description="Não há notificações de alunos registradas no período selecionado."
          />
        )}
      </ChartCard>
    </div>
  );
};
