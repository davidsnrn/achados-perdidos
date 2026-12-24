export type ReportModule = 'achados' | 'armarios' | 'inspecoes';
export type ReportScope = ReportModule[];

export interface ReportModuleOption {
  value: ReportModule;
  label: string;
  shortLabel: string;
  fileSlug: string;
  subtitle: string;
}

export const REPORT_MODULE_OPTIONS: ReportModuleOption[] = [
  {
    value: 'achados',
    label: 'Achados e Perdidos',
    shortLabel: 'Achados e Perdidos',
    fileSlug: 'relatorio-achados',
    subtitle: 'Itens registrados, situação atual e devoluções no período',
  },
  {
    value: 'armarios',
    label: 'Armários',
    shortLabel: 'Armários',
    fileSlug: 'relatorio-armarios',
    subtitle: 'Ocupação atual dos armários e movimentações no período',
  },
  {
    value: 'inspecoes',
    label: 'Notificação de Alunos',
    shortLabel: 'Notificação de Alunos',
    fileSlug: 'relatorio-notificacoes',
    subtitle: 'Notificações de alunos registradas no período',
  },
];

export const ALL_REPORT_MODULES: ReportModule[] = REPORT_MODULE_OPTIONS.map(option => option.value);

const isReportModule = (value: unknown): value is ReportModule => (
  value === 'achados' || value === 'armarios' || value === 'inspecoes'
);

export const normalizeReportScope = (scope?: ReportScope | null): ReportModule[] => {
  if (!Array.isArray(scope)) return [...ALL_REPORT_MODULES];
  const selected = new Set(scope.filter(isReportModule));
  const normalized = ALL_REPORT_MODULES.filter(module => selected.has(module));
  return normalized.length > 0 ? normalized : [...ALL_REPORT_MODULES];
};

export const getSelectedReportModules = (scope?: ReportScope | null): ReportModuleOption[] => {
  const normalized = normalizeReportScope(scope);
  return REPORT_MODULE_OPTIONS.filter(option => normalized.includes(option.value));
};

export const isCompleteReportScope = (
  scope?: ReportScope | null,
  availableModules?: ReportScope | null,
): boolean => {
  const modules = normalizeReportScope(scope);
  const allowed = normalizeReportScope(availableModules);
  return modules.length === allowed.length && allowed.every(module => modules.includes(module));
};

export const getReportScopeLabel = (
  scope?: ReportScope | null,
  availableModules?: ReportScope | null,
): string => {
  const modules = normalizeReportScope(scope);
  const allowed = normalizeReportScope(availableModules);
  if (modules.length === 1) {
    return getSelectedReportModules(modules)[0]?.label || 'Relatório';
  }
  if (isCompleteReportScope(modules, allowed)) {
    return allowed.length === ALL_REPORT_MODULES.length
      ? 'Relatório completo (todos os módulos)'
      : 'Relatório completo (módulos permitidos)';
  }
  const labels = getSelectedReportModules(modules).map(option => option.label);
  return `${labels.join(' + ')} (parcial)`;
};

export const getReportScopeShortLabel = (
  scope?: ReportScope | null,
  availableModules?: ReportScope | null,
): string => {
  const modules = normalizeReportScope(scope);
  if (isCompleteReportScope(modules, availableModules)) return 'Completo';
  return getSelectedReportModules(modules).map(option => option.shortLabel).join(' + ') || 'Completo';
};

export const getReportTitle = (
  scope?: ReportScope | null,
  availableModules?: ReportScope | null,
  uppercase = false,
): string => {
  const modules = normalizeReportScope(scope);
  const allowed = normalizeReportScope(availableModules);
  if (modules.length === 1) {
    const label = getSelectedReportModules(modules)[0]?.label || 'Relatório';
    return uppercase ? `RELATÓRIO DE ${label.toUpperCase()}` : `Relatório de ${label}`;
  }
  if (isCompleteReportScope(modules, allowed)) {
    return uppercase ? 'RELATÓRIO CONSOLIDADO DE AÇÕES' : 'Relatório Consolidado de Ações';
  }
  const labels = getSelectedReportModules(modules).map(option => option.label);
  return uppercase
    ? `RELATÓRIO DE ${labels.map(l => l.toUpperCase()).join(' + ')} (PARCIAL)`
    : `Relatório de ${labels.join(' + ')} (parcial)`;
};

export const getReportSubtitle = (scope?: ReportScope | null): string => {
  const modules = normalizeReportScope(scope);
  if (modules.length === 1) {
    return getSelectedReportModules(modules)[0]?.subtitle || '';
  }
  return getSelectedReportModules(modules).map(option => option.label).join(' • ');
};

export const getReportFileSlug = (
  scope?: ReportScope | null,
  availableModules?: ReportScope | null,
): string => {
  const modules = normalizeReportScope(scope);
  if (modules.length === 1) {
    return getSelectedReportModules(modules)[0]?.fileSlug || 'relatorio';
  }
  if (isCompleteReportScope(modules, availableModules)) return 'relatorio-consolidado';
  return `relatorio-${modules.join('-')}`;
};
