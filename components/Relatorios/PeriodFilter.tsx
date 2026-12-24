import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  ChevronDown,
  Download,
  FileSpreadsheet,
  FileText,
  Layers,
  Loader2,
  Printer,
  RefreshCcw,
} from 'lucide-react';
import { DateRange, PeriodPreset, formatPeriodLabel } from '../../utils/reports/period';
import {
  REPORT_MODULE_OPTIONS,
  ReportModule,
  ReportScope,
  getReportScopeLabel,
} from '../../utils/reports/scope';

export type ReportExportFormat = 'pdf' | 'xlsx' | 'print';

interface PeriodFilterProps {
  draftStart: string;
  draftEnd: string;
  appliedRange: DateRange;
  activePreset: PeriodPreset | null;
  scope: ReportScope;
  availableModules: ReportModule[];
  periodError?: string | null;
  busy: boolean;
  exporting: ReportExportFormat | null;
  lastUpdatedAt: Date | null;
  exportDisabled?: boolean;
  onStartChange: (value: string) => void;
  onEndChange: (value: string) => void;
  onSelectPreset: (preset: PeriodPreset) => void;
  onApply: () => void;
  onScopeChange: (scope: ReportScope) => void;
  onExport: (format: ReportExportFormat) => void;
}

const PRESETS: Array<{ key: PeriodPreset; label: string }> = [
  { key: 'month', label: 'Mês atual' },
  { key: 'semester', label: 'Semestre atual' },
  { key: 'year', label: 'Ano atual' },
];

export const PeriodFilter: React.FC<PeriodFilterProps> = ({
  draftStart,
  draftEnd,
  appliedRange,
  activePreset,
  scope,
  availableModules,
  periodError,
  busy,
  exporting,
  lastUpdatedAt,
  exportDisabled = false,
  onStartChange,
  onEndChange,
  onSelectPreset,
  onApply,
  onScopeChange,
  onExport,
}) => {
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const exportAreaRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (exportAreaRef.current && !exportAreaRef.current.contains(event.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setExportMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [exportMenuOpen]);

  const isGeneratingFile = exporting !== null && exporting !== 'print';
  const selectedModules = new Set(scope);
  const allModulesSelected = availableModules.length > 0 && availableModules.every(module => selectedModules.has(module));

  const handleToggleModule = (module: ReportModule) => {
    if (selectedModules.has(module)) {
      if (scope.length === 1) return;
      selectedModules.delete(module);
    } else {
      selectedModules.add(module);
    }
    onScopeChange(availableModules.filter(available => selectedModules.has(available)));
  };

  const handleExportOption = (format: ReportExportFormat) => {
    setExportMenuOpen(false);
    onExport(format);
  };

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 sm:p-5 space-y-4">
      <div className="flex flex-col xl:flex-row xl:items-end gap-4 xl:justify-between">
        <div className="flex flex-col md:flex-row md:items-end gap-4">
          <div>
            <span className="flex items-center gap-1.5 text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2">
              <Calendar size={13} /> Período
            </span>
            <div className="inline-flex w-full sm:w-auto bg-gray-100 p-1 rounded-xl">
              {PRESETS.map(preset => {
                const isActive = activePreset === preset.key;
                return (
                  <button
                    key={preset.key}
                    type="button"
                    disabled={busy}
                    onClick={() => onSelectPreset(preset.key)}
                    className={`flex-1 sm:flex-none px-3 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap disabled:opacity-60 disabled:cursor-not-allowed ${
                      isActive
                        ? 'bg-white text-ifrn-darkGreen shadow-sm'
                        : 'text-gray-500 hover:text-gray-700'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-end gap-3">
            <div className="flex-1 sm:flex-none min-w-0">
              <label
                htmlFor="relatorios-data-inicial"
                className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2"
              >
                Data inicial
              </label>
              <input
                id="relatorios-data-inicial"
                type="date"
                value={draftStart}
                onChange={event => onStartChange(event.target.value)}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs sm:text-sm font-medium text-gray-700 focus:ring-2 focus:ring-ifrn-green/20 focus:border-ifrn-green outline-none transition-all"
              />
            </div>
            <div className="flex-1 sm:flex-none min-w-0">
              <label
                htmlFor="relatorios-data-final"
                className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2"
              >
                Data final
              </label>
              <input
                id="relatorios-data-final"
                type="date"
                value={draftEnd}
                onChange={event => onEndChange(event.target.value)}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs sm:text-sm font-medium text-gray-700 focus:ring-2 focus:ring-ifrn-green/20 focus:border-ifrn-green outline-none transition-all"
              />
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onApply}
          disabled={busy}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-ifrn-green text-white text-sm font-bold hover:bg-ifrn-darkGreen transition-colors shadow-md shadow-green-100 disabled:opacity-60 disabled:cursor-not-allowed w-full xl:w-auto"
        >
          <RefreshCcw size={16} className={busy ? 'animate-spin' : ''} />
          Atualizar / Filtrar
        </button>
      </div>

      {periodError && (
        <div
          role="alert"
          className="flex items-center gap-2 p-3 bg-red-50 text-red-600 text-xs font-medium rounded-xl border border-red-100"
        >
          <AlertCircle size={15} className="shrink-0" />
          <span>{periodError}</span>
        </div>
      )}

      <div className="pt-3 border-t border-gray-100 space-y-3">
        {availableModules.length > 1 && (
          <div className="flex flex-col lg:flex-row lg:items-center gap-2.5 lg:gap-4">
            <span className="flex items-center gap-1.5 text-[10px] font-bold text-gray-400 uppercase tracking-widest shrink-0">
              <Layers size={13} /> Módulos do relatório
            </span>
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Módulos do relatório">
              <button
                type="button"
                disabled={busy || exporting !== null}
                aria-pressed={allModulesSelected}
                onClick={() => onScopeChange([...availableModules])}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${
                  allModulesSelected
                    ? 'bg-ifrn-green text-white border-ifrn-green shadow-sm'
                    : 'bg-white text-gray-600 border-gray-200 hover:border-ifrn-green hover:text-ifrn-green'
                }`}
              >
                {allModulesSelected && <Check size={13} />}
                Completo
              </button>
              <span className="hidden sm:block w-px h-5 bg-gray-200 mx-0.5" aria-hidden="true" />
              {REPORT_MODULE_OPTIONS.filter(option => availableModules.includes(option.value)).map(option => {
                const isActive = selectedModules.has(option.value);
                const isLastSelected = isActive && scope.length === 1;
                return (
                  <button
                    key={option.value}
                    type="button"
                    disabled={busy || exporting !== null || isLastSelected}
                    aria-pressed={isActive}
                    title={isLastSelected ? 'Mantenha pelo menos um módulo selecionado' : undefined}
                    onClick={() => handleToggleModule(option.value)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${
                      isActive
                        ? 'bg-ifrn-green text-white border-ifrn-green shadow-sm'
                        : 'bg-white text-gray-600 border-gray-200 hover:border-ifrn-green hover:text-ifrn-green'
                    }`}
                  >
                    {isActive && <Check size={13} />}
                    {option.shortLabel}
                  </button>
                );
              })}
            </div>
            <span className="text-[11px] text-gray-400 lg:ml-auto">
              Use “Completo” ou selecione apenas alguns módulos. Aplicado à visualização, PDF, Excel e impressão.
            </span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="text-xs text-gray-500 space-y-0.5">
            <p>
              Período aplicado: <strong className="text-gray-700">{formatPeriodLabel(appliedRange)}</strong>
            </p>
            {lastUpdatedAt && (
              <p className="text-[11px] text-gray-400">
                Última atualização: {lastUpdatedAt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
              </p>
            )}
          </div>

          <div ref={exportAreaRef} className="relative w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setExportMenuOpen(open => !open)}
              disabled={busy || exportDisabled || exporting !== null}
              aria-haspopup="menu"
              aria-expanded={exportMenuOpen}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-gray-200 text-gray-700 hover:border-ifrn-green hover:text-ifrn-green text-sm font-bold transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isGeneratingFile ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
              {isGeneratingFile ? 'Gerando...' : 'Exportar Relatório'}
              <ChevronDown size={15} className={`transition-transform ${exportMenuOpen ? 'rotate-180' : ''}`} />
            </button>

            {exportMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-full sm:w-72 bg-white rounded-2xl shadow-xl border border-gray-100 py-1.5 z-30 overflow-hidden"
              >
                <div className="px-4 py-2 border-b border-gray-100 bg-gray-50/60">
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Exportar</p>
                  <p className="text-xs font-bold text-gray-700 truncate">{getReportScopeLabel(scope, availableModules)}</p>
                </div>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleExportOption('pdf')}
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-left text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-ifrn-green transition-colors"
                >
                  <FileText size={16} className="text-red-500" /> Baixar PDF (com gráficos)
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleExportOption('xlsx')}
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-left text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-ifrn-green transition-colors"
                >
                  <FileSpreadsheet size={16} className="text-ifrn-green" /> Baixar Excel (.xlsx)
                </button>
                <div className="my-1 border-t border-gray-100" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleExportOption('print')}
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-left text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-ifrn-green transition-colors"
                >
                  <Printer size={16} className="text-gray-500" /> Imprimir relatório
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
