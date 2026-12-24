import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  BarChart3,
  Building2,
  CheckCircle2,
  DoorOpen,
  Key,
  Package,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react';
import { Campus, FoundItem, NotificationType, Setor, StudentNotification, User, UserLevel } from '../../types';
import { Locker } from '../../types-armarios';
import { StorageService } from '../../services/storage';
import { hasModuleAccess } from '../../utils/permissions';
import {
  DateRange,
  PeriodPreset,
  formatPeriodLabel,
  getPresetRange,
  validateDateRange,
} from '../../utils/reports/period';
import {
  aggregateAchados,
  aggregateArmarios,
  aggregateInspecoes,
} from '../../utils/reports/aggregate';
import {
  ConsolidatedReportData,
  ReportExportMeta,
  exportReportPdf,
  exportReportXlsx,
} from '../../utils/reports/export';
import { ReportModule, ReportScope, getReportScopeLabel, normalizeReportScope } from '../../utils/reports/scope';
import { KpiCard } from './KpiCard';
import { PeriodFilter, ReportExportFormat } from './PeriodFilter';
import { ReportSection, SectionErrorState } from './ReportSection';
import { AchadosCharts, ArmariosCharts, InspecoesCharts } from './ReportCharts';
import { PrintReport } from './PrintReport';

interface RelatoriosTabProps {
  user: User;
  campuses: Campus[];
  setores: Setor[];
  adminGlobalCampusId?: string | null;
  adminGlobalSetorId?: string | null;
}

type SectionKey = 'achados' | 'armarios' | 'inspecoes';
type SectionErrors = Partial<Record<SectionKey, string>>;

const getErrorMessage = (error: unknown): string => {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = String((error as { message?: unknown }).message || '').trim();
    if (message) return message;
  }
  if (typeof error === 'string' && error.trim()) return error.trim();
  return 'Ocorreu um erro ao consultar os dados. Tente novamente.';
};

const ChartCardSkeleton: React.FC = () => (
  <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden animate-pulse">
    <div className="px-6 py-4 border-b border-gray-100 bg-gray-50/50">
      <div className="h-4 w-44 bg-gray-200/70 rounded-full" />
      <div className="h-3 w-56 bg-gray-100 rounded-full mt-2" />
    </div>
    <div className="p-6">
      <div className="h-60 w-full bg-gray-50 rounded-2xl" />
    </div>
  </div>
);

interface ReportsSkeletonProps {
  canAchados: boolean;
  canArmarios: boolean;
  canInspecoes: boolean;
}

const ReportsSkeleton: React.FC<ReportsSkeletonProps> = ({ canAchados, canArmarios, canInspecoes }) => (
  <div className="space-y-8 sm:space-y-10">
    {canAchados && (
      <ReportSection
        title="Achados e Perdidos"
        subtitle="Itens registrados e devolvidos no período."
        icon={<Package size={22} />}
        accentClass="bg-green-50 text-ifrn-green"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <KpiCard loading label="" value="" icon={null} />
          <KpiCard loading label="" value="" icon={null} />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
          <ChartCardSkeleton />
          <ChartCardSkeleton />
        </div>
      </ReportSection>
    )}

    {canArmarios && (
      <ReportSection
        title="Armários"
        subtitle="Ocupação, disponibilidade e movimentações no período."
        icon={<Key size={22} />}
        accentClass="bg-emerald-50 text-emerald-700"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          <KpiCard loading label="" value="" icon={null} />
          <KpiCard loading label="" value="" icon={null} />
          <KpiCard loading label="" value="" icon={null} />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
          <ChartCardSkeleton />
          <ChartCardSkeleton />
        </div>
      </ReportSection>
    )}

    {canInspecoes && (
      <ReportSection
        title="Notificação de Alunos"
        subtitle="Notificações de alunos registradas no período."
        icon={<ShieldAlert size={22} />}
        accentClass="bg-red-50 text-red-600"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <KpiCard loading label="" value="" icon={null} />
          <KpiCard loading label="" value="" icon={null} />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
          <ChartCardSkeleton />
          <ChartCardSkeleton />
        </div>
      </ReportSection>
    )}
  </div>
);

export const RelatoriosTab: React.FC<RelatoriosTabProps> = ({
  user,
  campuses,
  setores,
  adminGlobalCampusId,
  adminGlobalSetorId,
}) => {
  const canAchados = hasModuleAccess(user, 'achados');
  const canArmarios = hasModuleAccess(user, 'armarios');
  const canInspecoes = hasModuleAccess(user, 'notificacoes');
  const canViewAnySection = canAchados || canArmarios || canInspecoes;

  const accessibleModules = useMemo<ReportModule[]>(() => {
    const modules: ReportModule[] = [];
    if (canAchados) modules.push('achados');
    if (canArmarios) modules.push('armarios');
    if (canInspecoes) modules.push('inspecoes');
    return modules;
  }, [canAchados, canArmarios, canInspecoes]);

  const [reportScope, setReportScope] = useState<ReportScope>(() => [...accessibleModules]);

  useEffect(() => {
    setReportScope(previous => {
      const allowed = normalizeReportScope(previous).filter(module => accessibleModules.includes(module));
      const next = allowed.length > 0 ? allowed : [...accessibleModules];
      if (
        next.length === previous.length
        && next.every((module, index) => module === previous[index])
      ) {
        return previous;
      }
      return next;
    });
  }, [accessibleModules]);

  const showAchados = canAchados && reportScope.includes('achados');
  const showArmarios = canArmarios && reportScope.includes('armarios');
  const showInspecoes = canInspecoes && reportScope.includes('inspecoes');

  const campusId = user.level === UserLevel.ADMIN ? (adminGlobalCampusId || undefined) : user.campus_id;
  const setorId = user.level === UserLevel.ADMIN ? (adminGlobalSetorId || undefined) : user.setor_id;
  const scopeKey = `${user.id}|${campusId || ''}|${setorId || ''}|${canAchados ? '1' : '0'}${canArmarios ? '1' : '0'}${canInspecoes ? '1' : '0'}`;

  const campusName = useMemo(() => {
    if (user.level === UserLevel.ADMIN) {
      if (!adminGlobalCampusId) return 'Todos os câmpus';
      return campuses.find(campus => campus.id === adminGlobalCampusId)?.name || 'Câmpus selecionado';
    }
    return campuses.find(campus => campus.id === user.campus_id)?.name || 'Câmpus do usuário';
  }, [user, adminGlobalCampusId, campuses]);

  const setorName = useMemo(() => {
    if (user.level === UserLevel.ADMIN) {
      if (!adminGlobalSetorId) return 'Todos os setores';
      return setores.find(setor => setor.id === adminGlobalSetorId)?.name || 'Setor selecionado';
    }
    return setores.find(setor => setor.id === user.setor_id)?.name || (user.setor_id ? 'Setor do usuário' : 'Sem setor');
  }, [user, adminGlobalSetorId, setores]);

  const initialRange = useMemo<DateRange>(() => getPresetRange('month'), []);
  const [draftRange, setDraftRange] = useState<DateRange>(initialRange);
  const [appliedRange, setAppliedRange] = useState<DateRange>(initialRange);
  const [activePreset, setActivePreset] = useState<PeriodPreset | null>('month');
  const [periodError, setPeriodError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const [items, setItems] = useState<FoundItem[]>([]);
  const [lockers, setLockers] = useState<Locker[]>([]);
  const [notifications, setNotifications] = useState<StudentNotification[]>([]);
  const [notificationTypes, setNotificationTypes] = useState<NotificationType[]>([]);

  const [loading, setLoading] = useState(canViewAnySection);
  const [refreshing, setRefreshing] = useState(false);
  const [sectionErrors, setSectionErrors] = useState<SectionErrors>({});
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);
  const [exporting, setExporting] = useState<ReportExportFormat | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const fetchIdRef = useRef(0);
  const loadedScopeRef = useRef<string | null>(null);

  useEffect(() => {
    if (!canViewAnySection) {
      setLoading(false);
      setRefreshing(false);
      return;
    }

    let cancelled = false;
    const fetchId = ++fetchIdRef.current;
    const isCurrent = () => !cancelled && fetchIdRef.current === fetchId;

    const isScopeChange = loadedScopeRef.current !== scopeKey;
    if (isScopeChange) {
      setLoading(true);
      setRefreshing(false);
      setSectionErrors({});
      if (loadedScopeRef.current !== null) {
        setItems([]);
        setLockers([]);
        setNotifications([]);
        setNotificationTypes([]);
        setLastUpdatedAt(null);
      }
    } else {
      setRefreshing(true);
    }

    let anySuccess = false;
    const tasks: Promise<void>[] = [];

    if (canAchados) {
      tasks.push(
        StorageService.getItems(campusId, setorId)
          .then(data => {
            if (!isCurrent()) return;
            anySuccess = true;
            setItems(data);
            setSectionErrors(prev => ({ ...prev, achados: undefined }));
          })
          .catch(error => {
            if (!isCurrent()) return;
            console.error('[Relatórios] Erro ao carregar Achados e Perdidos:', error);
            setSectionErrors(prev => ({ ...prev, achados: getErrorMessage(error) }));
          }),
      );
    }

    if (canArmarios) {
      tasks.push(
        StorageService.getLockers(campusId, setorId)
          .then(data => {
            if (!isCurrent()) return;
            anySuccess = true;
            setLockers(data);
            setSectionErrors(prev => ({ ...prev, armarios: undefined }));
          })
          .catch(error => {
            if (!isCurrent()) return;
            console.error('[Relatórios] Erro ao carregar Armários:', error);
            setSectionErrors(prev => ({ ...prev, armarios: getErrorMessage(error) }));
          }),
      );
    }

    if (canInspecoes) {
      tasks.push(
        Promise.all([
          StorageService.getNotifications(campusId, setorId),
          StorageService.getNotificationTypes(campusId, setorId),
        ])
          .then(([fetchedNotifications, fetchedTypes]) => {
            if (!isCurrent()) return;
            anySuccess = true;
            setNotifications(fetchedNotifications);
            setNotificationTypes(fetchedTypes);
            setSectionErrors(prev => ({ ...prev, inspecoes: undefined }));
          })
          .catch(error => {
            if (!isCurrent()) return;
            console.error('[Relatórios] Erro ao carregar Notificação de Alunos:', error);
            setSectionErrors(prev => ({ ...prev, inspecoes: getErrorMessage(error) }));
          }),
      );
    }

    Promise.allSettled(tasks).then(() => {
      if (!isCurrent()) return;
      if (anySuccess || tasks.length === 0) {
        setLastUpdatedAt(new Date());
      }
      setLoading(false);
      setRefreshing(false);
      loadedScopeRef.current = scopeKey;
    });

    return () => {
      cancelled = true;
    };
  }, [scopeKey, reloadToken, canAchados, canArmarios, canInspecoes, canViewAnySection, campusId, setorId]);

  const achadosReport = useMemo(
    () => (canAchados ? aggregateAchados(items, appliedRange) : null),
    [canAchados, items, appliedRange],
  );

  const armariosReport = useMemo(
    () => (canArmarios ? aggregateArmarios(lockers, appliedRange) : null),
    [canArmarios, lockers, appliedRange],
  );

  const inspecoesReport = useMemo(
    () => (canInspecoes ? aggregateInspecoes(notifications, notificationTypes, appliedRange) : null),
    [canInspecoes, notifications, notificationTypes, appliedRange],
  );

  const availableExportData = useMemo<ConsolidatedReportData>(() => {
    const data: ConsolidatedReportData = {};
    if (canAchados && !sectionErrors.achados && achadosReport) {
      data.achados = achadosReport;
    }
    if (canArmarios && !sectionErrors.armarios && armariosReport) {
      data.armarios = armariosReport;
    }
    if (canInspecoes && !sectionErrors.inspecoes && inspecoesReport) {
      data.inspecoes = inspecoesReport;
    }
    return data;
  }, [canAchados, canArmarios, canInspecoes, sectionErrors, achadosReport, armariosReport, inspecoesReport]);

  const scopedExportData = useMemo<ConsolidatedReportData>(() => {
    const data: ConsolidatedReportData = {};
    if (showAchados && availableExportData.achados) data.achados = availableExportData.achados;
    if (showArmarios && availableExportData.armarios) data.armarios = availableExportData.armarios;
    if (showInspecoes && availableExportData.inspecoes) data.inspecoes = availableExportData.inspecoes;
    return data;
  }, [availableExportData, showAchados, showArmarios, showInspecoes]);

  const makeExportMeta = (scope: ReportScope): ReportExportMeta => ({
    periodStart: appliedRange.start,
    periodEnd: appliedRange.end,
    periodLabel: formatPeriodLabel(appliedRange),
    campusName,
    setorName,
    generatedAt: new Date(),
    generatedBy: user.name,
    scope,
    availableModules: accessibleModules,
  });

  const printMeta: ReportExportMeta = {
    periodStart: appliedRange.start,
    periodEnd: appliedRange.end,
    periodLabel: formatPeriodLabel(appliedRange),
    campusName,
    setorName,
    generatedAt: lastUpdatedAt || new Date(),
    generatedBy: user.name,
    scope: reportScope,
    availableModules: accessibleModules,
  };

  const handleStartChange = (value: string) => {
    setDraftRange(prev => ({ ...prev, start: value }));
    setActivePreset(null);
    if (periodError) setPeriodError(null);
  };

  const handleEndChange = (value: string) => {
    setDraftRange(prev => ({ ...prev, end: value }));
    setActivePreset(null);
    if (periodError) setPeriodError(null);
  };

  const handleSelectPreset = (preset: PeriodPreset) => {
    const range = getPresetRange(preset);
    setDraftRange(range);
    setAppliedRange(range);
    setActivePreset(preset);
    setPeriodError(null);
    setExportError(null);
    setReloadToken(token => token + 1);
  };

  const handleApply = () => {
    const error = validateDateRange(draftRange.start, draftRange.end);
    if (error) {
      setPeriodError(error);
      return;
    }
    setPeriodError(null);
    setExportError(null);
    setAppliedRange(draftRange);
    setReloadToken(token => token + 1);
  };

  const handleRetrySection = (section: SectionKey) => {
    setSectionErrors(prev => ({ ...prev, [section]: undefined }));
    setReloadToken(token => token + 1);
  };

  const handleScopeChange = (nextScope: ReportScope) => {
    const allowed = normalizeReportScope(nextScope).filter(module => accessibleModules.includes(module));
    if (allowed.length === 0) return;
    setReportScope(allowed);
    setExportError(null);
  };

  const handleExport = useCallback(async (format: ReportExportFormat) => {
    setExportError(null);

    if (loading || refreshing) {
      setExportError('Aguarde o carregamento dos dados antes de exportar.');
      return;
    }

    const actionLabel = format === 'print' ? 'imprimir' : 'exportar';
    const singleScopeError = reportScope.length === 1 ? sectionErrors[reportScope[0]] : undefined;

    if (Object.keys(scopedExportData).length === 0) {
      setExportError(
        singleScopeError
          ? `Não foi possível ${actionLabel} ${getReportScopeLabel(reportScope)}: o módulo selecionado apresenta erro de carregamento.`
          : `Não há dados disponíveis para ${actionLabel} no escopo selecionado. Verifique os módulos com erro e tente novamente.`,
      );
      return;
    }

    if (format === 'print') {
      window.setTimeout(() => window.print(), 60);
      return;
    }

    setExporting(format);
    try {
      const meta = makeExportMeta(reportScope);
      if (format === 'pdf') {
        await exportReportPdf(scopedExportData, meta);
      } else if (format === 'xlsx') {
        await exportReportXlsx(scopedExportData, meta);
      }
    } catch (error) {
      console.error('[Relatórios] Erro ao exportar relatório:', error);
      setExportError('Não foi possível gerar o arquivo do relatório. Tente novamente.');
    } finally {
      setExporting(null);
    }
  }, [
    loading,
    refreshing,
    scopedExportData,
    reportScope,
    sectionErrors,
    appliedRange,
    campusName,
    setorName,
    user.name,
    accessibleModules,
  ]);

  const busy = loading || refreshing;

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-gradient-to-br from-ifrn-green to-emerald-600 text-white flex items-center justify-center shadow-md shadow-green-100 shrink-0">
            <BarChart3 size={24} />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl lg:text-3xl font-black text-gray-900 tracking-tight leading-tight">
              Relatórios e Consolidação
            </h1>
            <p className="text-xs sm:text-sm text-gray-500 font-medium mt-1">
              Indicadores consolidados das ações do setor no período.
            </p>
          </div>
        </div>

        <div className="inline-flex items-center gap-2 text-xs font-bold text-gray-600 bg-white border border-gray-100 rounded-2xl px-3.5 py-2 shadow-sm w-fit max-w-full">
          <Building2 size={15} className="text-ifrn-green shrink-0" />
          <span className="truncate">{campusName} • {setorName}</span>
        </div>
      </div>

      <PeriodFilter
        draftStart={draftRange.start}
        draftEnd={draftRange.end}
        appliedRange={appliedRange}
        activePreset={activePreset}
        scope={reportScope}
        availableModules={accessibleModules}
        periodError={periodError}
        busy={busy}
        exporting={exporting}
        lastUpdatedAt={lastUpdatedAt}
        exportDisabled={!canViewAnySection || exporting !== null}
        onStartChange={handleStartChange}
        onEndChange={handleEndChange}
        onSelectPreset={handleSelectPreset}
        onApply={handleApply}
        onScopeChange={handleScopeChange}
        onExport={handleExport}
      />

      {exportError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 p-3.5 bg-red-50 text-red-600 text-xs sm:text-sm font-medium rounded-2xl border border-red-100"
        >
          <span className="flex items-center gap-2">
            <AlertCircle size={17} className="shrink-0" />
            {exportError}
          </span>
          <button
            type="button"
            onClick={() => setExportError(null)}
            className="p-1 rounded-lg hover:bg-red-100 transition-colors shrink-0"
            aria-label="Fechar aviso"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {!canViewAnySection ? (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-10 text-center">
          <div className="w-14 h-14 rounded-2xl bg-gray-50 text-gray-300 flex items-center justify-center mx-auto mb-3">
            <ShieldAlert size={26} />
          </div>
          <p className="text-sm font-bold text-gray-700">Acesso não autorizado</p>
          <p className="text-xs text-gray-500 mt-1 max-w-sm mx-auto leading-relaxed">
            Seu usuário não possui permissão para visualizar os módulos consolidados neste relatório.
          </p>
        </div>
      ) : loading ? (
        <ReportsSkeleton canAchados={showAchados} canArmarios={showArmarios} canInspecoes={showInspecoes} />
      ) : (
        <div className="space-y-8 sm:space-y-10">
          {showAchados && (
            <ReportSection
              title="Achados e Perdidos"
              subtitle="Itens registrados e devolvidos no período."
              icon={<Package size={22} />}
              accentClass="bg-green-50 text-ifrn-green"
            >
              {sectionErrors.achados ? (
                <SectionErrorState message={sectionErrors.achados} onRetry={() => handleRetrySection('achados')} />
              ) : achadosReport && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <KpiCard
                      label="Itens registrados no período"
                      value={achadosReport.totalRegistered}
                      hint="Itens cadastrados com data dentro do período selecionado."
                      icon={<Package size={22} />}
                      iconClass="bg-blue-50 text-blue-600"
                    />
                    <KpiCard
                      label="Itens entregues/devolvidos no período"
                      value={achadosReport.totalReturned}
                      hint="Devoluções registradas com data dentro do período selecionado."
                      icon={<CheckCircle2 size={22} />}
                      iconClass="bg-green-50 text-ifrn-green"
                    />
                  </div>
                  <AchadosCharts data={achadosReport} />
                </>
              )}
            </ReportSection>
          )}

          {showArmarios && (
            <ReportSection
              title="Armários"
              subtitle="Ocupação, disponibilidade e movimentações no período."
              icon={<Key size={22} />}
              accentClass="bg-emerald-50 text-emerald-700"
            >
              {sectionErrors.armarios ? (
                <SectionErrorState message={sectionErrors.armarios} onRetry={() => handleRetrySection('armarios')} />
              ) : armariosReport && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                    <KpiCard
                      label="Armários ocupados"
                      value={armariosReport.occupied}
                      hint={`${armariosReport.occupied} de ${armariosReport.totalLockers} armário(s) cadastrado(s)`}
                      icon={<Key size={22} />}
                      iconClass="bg-red-50 text-red-600"
                    />
                    <KpiCard
                      label="Armários disponíveis"
                      value={armariosReport.available}
                      hint={`${armariosReport.available} de ${armariosReport.totalLockers} armário(s) cadastrado(s)`}
                      icon={<DoorOpen size={22} />}
                      iconClass="bg-green-50 text-ifrn-green"
                    />
                    <KpiCard
                      label="Movimentações no período"
                      value={armariosReport.totalMovements}
                      hint={`${armariosReport.loansInPeriod} empréstimo(s) • ${armariosReport.returnsInPeriod} devolução(ões)`}
                      icon={<ArrowLeftRight size={22} />}
                      iconClass="bg-amber-50 text-amber-600"
                    />
                  </div>
                  <ArmariosCharts data={armariosReport} />
                </>
              )}
            </ReportSection>
          )}

          {showInspecoes && (
            <ReportSection
              title="Notificação de Alunos"
              subtitle="Notificações de alunos ativas no período."
              icon={<ShieldAlert size={22} />}
              accentClass="bg-red-50 text-red-600"
            >
              {sectionErrors.inspecoes ? (
                <SectionErrorState message={sectionErrors.inspecoes} onRetry={() => handleRetrySection('inspecoes')} />
              ) : inspecoesReport && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <KpiCard
                      label="Notificações no período"
                      value={inspecoesReport.totalInspections}
                      hint="Notificações de alunos ativas com data dentro do período."
                      icon={<ShieldAlert size={22} />}
                      iconClass="bg-red-50 text-red-600"
                    />
                    <KpiCard
                      label="Alunos distintos"
                      value={inspecoesReport.distinctStudents}
                      hint="Estudantes com pelo menos uma notificação no período."
                      icon={<Users size={22} />}
                      iconClass="bg-blue-50 text-blue-600"
                    />
                  </div>

                  {inspecoesReport.excludedDeletedCount > 0 && (
                    <div className="flex items-center gap-2 text-xs font-medium text-amber-700 bg-amber-50 border border-amber-100 rounded-xl px-3.5 py-2.5">
                      <AlertCircle size={15} className="shrink-0" />
                      <span>
                        {inspecoesReport.excludedDeletedCount} registro(s) excluído(s) não contabilizado(s) no período.
                      </span>
                    </div>
                  )}

                  <InspecoesCharts data={inspecoesReport} />
                </>
              )}
            </ReportSection>
          )}
        </div>
      )}

      <PrintReport data={scopedExportData} meta={printMeta} />
    </div>
  );
};
