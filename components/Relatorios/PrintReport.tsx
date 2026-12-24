import React from 'react';
import { DistributionSlice } from '../../utils/reports/aggregate';
import {
  ConsolidatedReportData,
  ReportExportMeta,
  buildKpiRows,
} from '../../utils/reports/export';
import {
  getReportScopeLabel,
  getReportSubtitle,
  getReportTitle,
} from '../../utils/reports/scope';

interface PrintReportProps {
  data: ConsolidatedReportData;
  meta: ReportExportMeta;
}

const PRINT_STYLES = `
  .relatorios-print-area {
    display: none;
  }
  @media print {
    @page {
      size: A4 portrait;
      margin: 12mm;
    }
    html, body {
      background: #ffffff !important;
      margin: 0 !important;
      padding: 0 !important;
    }
    body * {
      visibility: hidden !important;
      box-shadow: none !important;
      text-shadow: none !important;
      animation: none !important;
      transition: none !important;
    }
    .relatorios-print-area,
    .relatorios-print-area * {
      visibility: visible !important;
    }
    .relatorios-print-area {
      display: block !important;
      position: absolute !important;
      left: 0 !important;
      top: 0 !important;
      width: 100% !important;
      margin: 0 !important;
      padding: 0 !important;
      background: #ffffff !important;
      color: #111827 !important;
      font-family: Arial, Helvetica, sans-serif !important;
      font-size: 9.5px !important;
      line-height: 1.4 !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .relatorios-print-area * {
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .relatorios-print-area .rp-header {
      border-bottom: 2.5px solid #309B41;
      padding-bottom: 8px;
      margin-bottom: 10px;
    }
    .relatorios-print-area .rp-overline {
      font-size: 8px;
      letter-spacing: 0.4px;
      text-transform: uppercase;
      color: #4b5563;
      font-weight: 700;
    }
    .relatorios-print-area .rp-title {
      font-size: 20px;
      line-height: 1.15;
      margin: 4px 0 2px;
      color: #1F5A29;
      font-weight: 800;
    }
    .relatorios-print-area .rp-subtitle {
      font-size: 9px;
      color: #6b7280;
      margin: 0;
    }
    .relatorios-print-area .rp-meta {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 6px 14px;
      margin-bottom: 12px;
      padding: 8px 10px;
      background: #f6faf7;
      border: 1px solid #dcefe1;
      border-radius: 4px;
    }
    .relatorios-print-area .rp-meta-item span {
      display: block;
      font-size: 7.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      color: #6b7280;
    }
    .relatorios-print-area .rp-meta-item strong {
      display: block;
      font-size: 9.5px;
      color: #1f2937;
      font-weight: 700;
      word-break: break-word;
    }
    .relatorios-print-area .rp-section {
      margin-top: 12px;
    }
    .relatorios-print-area .rp-section-title {
      font-size: 12px;
      font-weight: 800;
      color: #1F5A29;
      margin: 0 0 5px;
      padding-left: 7px;
      border-left: 3px solid #309B41;
      break-after: avoid;
      page-break-after: avoid;
    }
    .relatorios-print-area .rp-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 4px;
      font-size: 8.8px;
    }
    .relatorios-print-area .rp-table thead {
      display: table-header-group;
    }
    .relatorios-print-area .rp-table tr {
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .relatorios-print-area .rp-table th {
      background: #309B41 !important;
      color: #ffffff !important;
      font-weight: 700;
      text-align: left;
      padding: 4px 6px;
      border: 1px solid #288235;
    }
    .relatorios-print-area .rp-table td {
      padding: 3.5px 6px;
      border: 1px solid #d1d5db;
      color: #1f2937;
      background: #ffffff;
      vertical-align: top;
      word-break: break-word;
    }
    .relatorios-print-area .rp-table tbody tr:nth-child(even) td {
      background: #f7faf7 !important;
    }
    .relatorios-print-area .rp-num {
      text-align: right !important;
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }
    .relatorios-print-area .rp-strong {
      font-weight: 700;
    }
    .relatorios-print-area .rp-note {
      font-size: 8px;
      color: #6b7280;
      margin: 4px 0 0;
      font-style: italic;
    }
    .relatorios-print-area .rp-chart-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 9px;
      margin: 7px 0 8px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .relatorios-print-area .rp-chart-card {
      border: 1px solid #e2e8f0;
      border-radius: 5px;
      padding: 7px 9px 8px;
      background: #ffffff;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .relatorios-print-area .rp-chart-card.rp-chart-wide {
      grid-column: 1 / -1;
    }
    .relatorios-print-area .rp-chart-title {
      margin: 0 0 2px;
      font-size: 9px;
      font-weight: 800;
      color: #1f2937;
    }
    .relatorios-print-area .rp-chart-subtitle {
      margin: 0 0 6px;
      font-size: 7.5px;
      color: #6b7280;
    }
    .relatorios-print-area .rp-chart-legend {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 10px;
      margin-bottom: 5px;
      font-size: 7.5px;
      color: #4b5563;
    }
    .relatorios-print-area .rp-chart-legend-item {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    .relatorios-print-area .rp-chart-dot {
      width: 7px;
      height: 7px;
      border-radius: 999px;
      display: inline-block;
    }
    .relatorios-print-area .rp-chart-plot {
      display: flex;
      align-items: flex-end;
      gap: 3px;
      height: 90px;
      border-bottom: 1px solid #cbd5e1;
      padding-top: 4px;
    }
    .relatorios-print-area .rp-chart-group {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      height: 100%;
      gap: 2px;
    }
    .relatorios-print-area .rp-chart-bars {
      flex: 1;
      display: flex;
      align-items: flex-end;
      justify-content: center;
      gap: 2px;
      min-height: 0;
    }
    .relatorios-print-area .rp-chart-bar {
      width: 10px;
      max-width: 45%;
      min-height: 1px;
      border-radius: 2px 2px 0 0;
    }
    .relatorios-print-area .rp-chart-label {
      font-size: 6.5px;
      color: #6b7280;
      text-align: center;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .relatorios-print-area .rp-chart-horizontal {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .relatorios-print-area .rp-chart-row {
      display: grid;
      grid-template-columns: 34% 1fr auto;
      align-items: center;
      gap: 6px;
      font-size: 7.8px;
      color: #374151;
    }
    .relatorios-print-area .rp-chart-row-label {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .relatorios-print-area .rp-chart-track {
      height: 8px;
      background: #f1f5f9;
      border-radius: 999px;
      overflow: hidden;
    }
    .relatorios-print-area .rp-chart-track-fill {
      height: 100%;
      border-radius: 999px;
      min-width: 2px;
    }
    .relatorios-print-area .rp-chart-row-value {
      font-weight: 700;
      color: #1f2937;
      white-space: nowrap;
      min-width: 42px;
      text-align: right;
    }
    .relatorios-print-area .rp-chart-empty {
      padding: 16px 8px;
      text-align: center;
      background: #f8fafc;
      border: 1px dashed #cbd5e1;
      border-radius: 4px;
      color: #6b7280;
      font-size: 8px;
    }
    .relatorios-print-area .rp-footer {
      margin-top: 16px;
      padding-top: 6px;
      border-top: 1px solid #d1d5db;
      font-size: 8px;
      color: #6b7280;
      display: flex;
      justify-content: space-between;
      gap: 12px;
    }
  }
`;

interface PrintBarSeries {
  name: string;
  color: string;
  values: number[];
}

const PrintGroupedBars: React.FC<{
  title: string;
  subtitle?: string;
  labels: string[];
  series: PrintBarSeries[];
  emptyMessage?: string;
  wide?: boolean;
}> = ({ title, subtitle, labels, series, emptyMessage = 'Nenhum registro no período.', wide = false }) => {
  let maxValue = 0;
  series.forEach(entry => {
    entry.values.forEach(value => {
      if (value > maxValue) maxValue = value;
    });
  });

  return (
    <div className={`rp-chart-card${wide ? ' rp-chart-wide' : ''}`}>
      <p className="rp-chart-title">{title}</p>
      {subtitle && <p className="rp-chart-subtitle">{subtitle}</p>}
      {maxValue <= 0 || labels.length === 0 ? (
        <div className="rp-chart-empty">{emptyMessage}</div>
      ) : (
        <>
          <div className="rp-chart-legend">
            {series.map(entry => (
              <span key={entry.name} className="rp-chart-legend-item">
                <span className="rp-chart-dot" style={{ backgroundColor: entry.color }} />
                {entry.name}
              </span>
            ))}
          </div>
          <div className="rp-chart-plot">
            {labels.map((label, index) => (
              <div className="rp-chart-group" key={`${label}-${index}`}>
                <div className="rp-chart-bars">
                  {series.map(entry => {
                    const value = entry.values[index] || 0;
                    const height = maxValue > 0 ? Math.max(2, (value / maxValue) * 100) : 0;
                    return (
                      <span
                        key={`${entry.name}-${index}`}
                        className="rp-chart-bar"
                        style={{ height: `${height}%`, backgroundColor: entry.color }}
                      />
                    );
                  })}
                </div>
                <span className="rp-chart-label">{label}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

const PrintDistributionBars: React.FC<{
  title: string;
  subtitle?: string;
  slices: DistributionSlice[];
  total: number;
  emptyMessage?: string;
  wide?: boolean;
}> = ({ title, subtitle, slices, total, emptyMessage = 'Nenhum registro no período.', wide = false }) => {
  const active = slices.filter(slice => slice.value > 0);

  return (
    <div className={`rp-chart-card${wide ? ' rp-chart-wide' : ''}`}>
      <p className="rp-chart-title">{title}</p>
      {subtitle && <p className="rp-chart-subtitle">{subtitle}</p>}
      {total <= 0 || active.length === 0 ? (
        <div className="rp-chart-empty">{emptyMessage}</div>
      ) : (
        <div className="rp-chart-horizontal">
          {slices.map(slice => {
            const pct = total > 0 ? Math.round((slice.value / total) * 100) : 0;
            return (
              <div className="rp-chart-row" key={slice.key}>
                <span className="rp-chart-row-label">{slice.name}</span>
                <span className="rp-chart-track">
                  <span
                    className="rp-chart-track-fill"
                    style={{ width: `${total > 0 ? (slice.value / total) * 100 : 0}%`, backgroundColor: slice.color }}
                  />
                </span>
                <span className="rp-chart-row-value">{slice.value} • {pct}%</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const PrintReport: React.FC<PrintReportProps> = ({ data, meta }) => {
  const kpiRows = buildKpiRows(data);
  const typeSum = data.inspecoes
    ? data.inspecoes.typeDistribution.reduce((sum, slice) => sum + slice.value, 0)
    : 0;

  return (
    <div className="relatorios-print-area">
      <style>{PRINT_STYLES}</style>

      <div className="rp-header">
        <div className="rp-overline">
          SIGAE • Instituto Federal de Educação, Ciência e Tecnologia do Rio Grande do Norte
        </div>
        <h1 className="rp-title">{getReportTitle(meta.scope, meta.availableModules)}</h1>
        <p className="rp-subtitle">{getReportSubtitle(meta.scope)}</p>
      </div>

      <div className="rp-meta">
        <div className="rp-meta-item">
          <span>Período</span>
          <strong>{meta.periodLabel}</strong>
        </div>
        <div className="rp-meta-item">
          <span>Câmpus</span>
          <strong>{meta.campusName}</strong>
        </div>
        <div className="rp-meta-item">
          <span>Setor</span>
          <strong>{meta.setorName}</strong>
        </div>
        <div className="rp-meta-item">
          <span>Gerado em</span>
          <strong>{meta.generatedAt.toLocaleString('pt-BR')}</strong>
        </div>
        <div className="rp-meta-item">
          <span>Gerado por</span>
          <strong>{meta.generatedBy}</strong>
        </div>
        <div className="rp-meta-item">
          <span>Escopo</span>
          <strong>{getReportScopeLabel(meta.scope, meta.availableModules)}</strong>
        </div>
      </div>

      <section className="rp-section">
        <h2 className="rp-section-title">Resumo de Indicadores</h2>
        <table className="rp-table">
          <thead>
            <tr>
              <th>Módulo</th>
              <th>Indicador</th>
              <th className="rp-num">Valor</th>
            </tr>
          </thead>
          <tbody>
            {kpiRows.map((row, index) => (
              <tr key={`${row.module}-${row.indicator}-${index}`}>
                <td>{row.module}</td>
                <td>{row.indicator}</td>
                <td className="rp-num rp-strong">{row.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {data.achados && (
        <>
          <section className="rp-section">
            <h2 className="rp-section-title">Achados e Perdidos</h2>
            <div className="rp-chart-grid">
              <PrintDistributionBars
                title="Distribuição por situação"
                subtitle="Situação atual dos itens cadastrados no período."
                slices={data.achados.statusDistribution}
                total={data.achados.totalRegistered}
                emptyMessage="Nenhum item cadastrado no período."
              />
              <PrintGroupedBars
                title="Evolução mensal"
                subtitle="Itens registrados x devolvidos em cada mês."
                labels={data.achados.monthly.map(point => point.label)}
                series={[
                  { name: 'Registrados', color: '#3B82F6', values: data.achados.monthly.map(point => point.registered) },
                  { name: 'Devolvidos', color: '#309B41', values: data.achados.monthly.map(point => point.returned) },
                ]}
                emptyMessage="Nenhum item registrado ou devolvido no período."
              />
            </div>

            <p className="rp-note">
              Critério de apuração: itens registrados pela data de cadastro (ou data do achado); devoluções pela data de devolução dentro do período.
              Itens descartados/doados não são contabilizados como devolução.
            </p>
          </section>
        </>
      )}

      {data.armarios && (
        <>
          <section className="rp-section">
            <h2 className="rp-section-title">Armários</h2>
            <div className="rp-chart-grid">
              <PrintDistributionBars
                title="Distribuição atual por status"
                subtitle="Retrato atual dos armários no escopo selecionado."
                slices={data.armarios.statusDistribution}
                total={data.armarios.totalLockers}
                emptyMessage="Nenhum armário cadastrado no escopo."
              />
              <PrintGroupedBars
                title="Movimentações por mês"
                subtitle="Empréstimos e devoluções no período."
                labels={data.armarios.monthly.map(point => point.label)}
                series={[
                  { name: 'Empréstimos', color: '#F59E0B', values: data.armarios.monthly.map(point => point.loans) },
                  { name: 'Devoluções', color: '#309B41', values: data.armarios.monthly.map(point => point.returns) },
                ]}
                emptyMessage="Nenhuma movimentação registrada no período."
              />
            </div>

            <p className="rp-note">
              Critério de apuração: a distribuição por status é um retrato do momento da geração e independe do período.
              As movimentações consideram empréstimos e devoluções com data no período, sem duplicar registros entre empréstimo atual e histórico.
            </p>
          </section>
        </>
      )}

      {data.inspecoes && (
        <>
          <section className="rp-section">
            <h2 className="rp-section-title">Notificação de Alunos</h2>
            <div className="rp-chart-grid">
              <PrintGroupedBars
                title="Evolução mensal das notificações"
                subtitle="Notificações de alunos registradas em cada mês."
                labels={data.inspecoes.monthly.map(point => point.label)}
                series={[
                  { name: 'Notificações registradas', color: '#EF4444', values: data.inspecoes.monthly.map(point => point.inspections) },
                ]}
                emptyMessage="Nenhuma notificação registrada no período."
              />
              <PrintDistributionBars
                title="Notificações por tipo"
                subtitle="Distribuição das notificações ativas do período."
                slices={data.inspecoes.typeDistribution}
                total={typeSum}
                emptyMessage="Nenhuma notificação registrada no período."
              />
            </div>

            {typeSum > data.inspecoes.totalInspections && (
              <p className="rp-note">
                Uma notificação pode estar associada a mais de um tipo; por isso a soma por tipo pode superar o total de notificações.
              </p>
            )}
            {data.inspecoes.excludedDeletedCount > 0 && (
              <p className="rp-note">
                {data.inspecoes.excludedDeletedCount} registro(s) excluído(s) não foram contabilizados no período.
              </p>
            )}
            <p className="rp-note">
              Critério de apuração: notificações ativas (não excluídas) com data dentro do período. Alunos distintos são contados pela matrícula.
            </p>
          </section>
        </>
      )}

      <div className="rp-footer">
        <span>{getReportTitle(meta.scope, meta.availableModules)} • SIGAE</span>
        <span>Período: {meta.periodLabel}</span>
      </div>
    </div>
  );
};
