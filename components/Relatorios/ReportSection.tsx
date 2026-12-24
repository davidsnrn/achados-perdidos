import React from 'react';
import { AlertTriangle, Inbox, RefreshCcw } from 'lucide-react';

interface ReportSectionProps {
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  accentClass?: string;
  children: React.ReactNode;
}

export const ReportSection: React.FC<ReportSectionProps> = ({
  title,
  subtitle,
  icon,
  accentClass = 'bg-green-50 text-ifrn-green',
  children,
}) => {
  return (
    <section className="space-y-4 sm:space-y-5">
      <div className="flex items-center gap-3">
        <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${accentClass}`}>
          {icon}
        </div>
        <div className="min-w-0">
          <h2 className="text-lg sm:text-xl font-black text-gray-800 leading-tight">{title}</h2>
          {subtitle && <p className="text-xs sm:text-sm text-gray-500 font-medium mt-0.5">{subtitle}</p>}
        </div>
      </div>
      {children}
    </section>
  );
};

interface ChartCardProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export const ChartCard: React.FC<ChartCardProps> = ({
  title,
  subtitle,
  icon,
  action,
  children,
  className = '',
}) => {
  return (
    <div className={`bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden flex flex-col ${className}`}>
      <div className="px-5 sm:px-6 py-4 border-b border-gray-100 bg-gray-50/50 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-bold text-gray-800 text-sm sm:text-base flex items-center gap-2">
            {icon}
            <span className="leading-snug">{title}</span>
          </h3>
          {subtitle && <p className="text-xs text-gray-500 mt-1 leading-relaxed">{subtitle}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      <div className="p-4 sm:p-6 flex-1">{children}</div>
    </div>
  );
};

interface ChartEmptyStateProps {
  title?: string;
  description?: string;
  icon?: React.ReactNode;
  compact?: boolean;
}

export const ChartEmptyState: React.FC<ChartEmptyStateProps> = ({
  title = 'Nenhum registro no período',
  description = 'Ajuste o período ou atualize os dados para visualizar os indicadores.',
  icon,
  compact = false,
}) => {
  return (
    <div className={`flex flex-col items-center justify-center text-center px-4 ${compact ? 'py-8 min-h-[180px]' : 'py-10 min-h-[240px]'}`}>
      <div className="w-14 h-14 rounded-2xl bg-gray-50 text-gray-300 flex items-center justify-center mb-3">
        {icon || <Inbox size={26} />}
      </div>
      <p className="text-sm font-bold text-gray-600">{title}</p>
      <p className="text-xs text-gray-400 font-medium mt-1 max-w-xs leading-relaxed">{description}</p>
    </div>
  );
};

interface SectionErrorStateProps {
  message?: string;
  onRetry: () => void;
}

export const SectionErrorState: React.FC<SectionErrorStateProps> = ({ message, onRetry }) => {
  return (
    <div className="bg-white rounded-2xl border border-red-100 shadow-sm p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
      <div className="flex items-start gap-3 min-w-0">
        <div className="p-3 rounded-xl bg-red-50 text-red-500 shrink-0">
          <AlertTriangle size={22} />
        </div>
        <div className="min-w-0">
          <p className="font-bold text-gray-800 text-sm">Não foi possível carregar esta seção</p>
          <p className="text-xs text-gray-500 mt-1 break-words">
            {message || 'Ocorreu um erro ao consultar os dados. Tente novamente.'}
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gray-50 hover:bg-green-50 text-gray-700 hover:text-ifrn-green border border-gray-200 hover:border-green-200 text-xs font-bold transition-colors shrink-0"
      >
        <RefreshCcw size={14} /> Tentar novamente
      </button>
    </div>
  );
};
