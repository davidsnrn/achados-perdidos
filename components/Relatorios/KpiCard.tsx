import React from 'react';

interface KpiCardProps {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon: React.ReactNode;
  iconClass?: string;
  loading?: boolean;
}

export const KpiCard: React.FC<KpiCardProps> = ({
  label,
  value,
  hint,
  icon,
  iconClass = 'bg-green-50 text-ifrn-green',
  loading = false,
}) => {
  if (loading) {
    return (
      <div className="bg-white p-5 sm:p-6 rounded-2xl border border-gray-100 shadow-sm animate-pulse">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="h-3 w-28 bg-gray-100 rounded-full" />
          <div className="h-11 w-11 bg-gray-100 rounded-xl" />
        </div>
        <div className="h-8 w-20 bg-gray-100 rounded-lg" />
        <div className="h-3 w-36 bg-gray-50 rounded-full mt-3" />
      </div>
    );
  }

  return (
    <div className="bg-white p-5 sm:p-6 rounded-2xl border border-gray-100 shadow-sm hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between gap-3 mb-3">
        <span className="text-[10px] sm:text-[11px] font-bold text-gray-400 uppercase tracking-widest leading-snug">
          {label}
        </span>
        <div className={`p-2.5 sm:p-3 rounded-xl shrink-0 ${iconClass}`}>
          {icon}
        </div>
      </div>
      <p className="text-3xl font-black text-gray-900 leading-none">{value}</p>
      {hint && <p className="text-xs text-gray-500 mt-2.5 font-medium">{hint}</p>}
    </div>
  );
};
