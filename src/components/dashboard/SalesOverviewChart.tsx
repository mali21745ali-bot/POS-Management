import { useMemo, useState } from 'react';
import { Calendar } from 'lucide-react';
import type { DashboardPeriod, PeriodSalesSummary } from '../../utils/dashboardAnalytics';
import { formatPKR } from '../../utils/storage';

interface SalesOverviewChartProps {
  period: DashboardPeriod;
  selectedDate: string;
  selectedMonth: string;
  summary: PeriodSalesSummary;
  onPeriodChange: (period: DashboardPeriod) => void;
  onDateChange: (date: string) => void;
  onMonthChange: (month: string) => void;
}

export function SalesOverviewChart({
  period,
  selectedDate,
  selectedMonth,
  summary,
  onPeriodChange,
  onDateChange,
  onMonthChange,
}: SalesOverviewChartProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const { maxVal, ticks } = useMemo(() => {
    const rawMax = Math.max(0, ...summary.chartPoints.map((p) => p.salesAmount));
    if (rawMax === 0) {
      return { maxVal: 1000, ticks: [0, 250, 500, 750, 1000] };
    }
    const magnitude = Math.pow(10, Math.floor(Math.log10(rawMax)));
    const normalized = rawMax / magnitude;
    let niceMaxFactor = 10;
    if (normalized <= 1) niceMaxFactor = 1;
    else if (normalized <= 2) niceMaxFactor = 2;
    else if (normalized <= 5) niceMaxFactor = 5;
    const niceMax = niceMaxFactor * magnitude;
    return {
      maxVal: niceMax,
      ticks: [0, niceMax * 0.25, niceMax * 0.5, niceMax * 0.75, niceMax],
    };
  }, [summary.chartPoints]);

  const svgWidth = 760;
  const svgHeight = 270;
  const padLeft = 74;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 38;
  const plotWidth = svgWidth - padLeft - padRight;
  const plotHeight = svgHeight - padTop - padBottom;

  const count = summary.chartPoints.length;
  const slotWidth = count > 0 ? plotWidth / count : plotWidth;
  const barWidth = Math.max(6, Math.min(34, slotWidth * 0.62));

  const activePoint = hoveredIndex !== null ? summary.chartPoints[hoveredIndex] ?? null : null;

  return (
    <section
      aria-label="Sales Overview Chart"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
    >
      {/* Header Controls: Title, Period Options (Daily / Weekly / Monthly), Date Picker */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-base font-semibold text-[#0F294A]">Sales Overview</h2>
          <p className="mt-0.5 text-xs text-slate-500">{summary.periodLabel}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Period Switcher */}
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
            {(['daily', 'weekly', 'monthly'] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => {
                  setHoveredIndex(null);
                  onPeriodChange(option);
                }}
                className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  period === option
                    ? 'bg-[#0F294A] text-white'
                    : 'text-slate-600 hover:bg-white hover:text-slate-900'
                }`}
              >
                {option === 'daily' ? 'Daily' : option === 'weekly' ? 'Weekly' : 'Monthly'}
              </button>
            ))}
          </div>

          {/* Date / Month Selector */}
          <div className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5">
            <Calendar className="h-3.5 w-3.5 text-[#0F294A]" />
            {period === 'monthly' ? (
              <input
                aria-label="Select calendar month"
                type="month"
                value={selectedMonth}
                onChange={(e) => {
                  if (e.target.value) onMonthChange(e.target.value);
                }}
                className="bg-transparent font-mono text-xs text-slate-800 focus:outline-none"
              />
            ) : (
              <input
                aria-label={period === 'weekly' ? 'Select week date' : 'Select date'}
                type="date"
                value={selectedDate}
                onChange={(e) => {
                  if (e.target.value) onDateChange(e.target.value);
                }}
                className="bg-transparent font-mono text-xs text-slate-800 focus:outline-none"
              />
            )}
          </div>
        </div>
      </div>

      {/* Selected Period Sales Figures */}
      <div className="mt-4 grid grid-cols-1 gap-3 border-b border-slate-100 pb-4 sm:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3">
          <p className="text-xs font-medium text-slate-500">
            {period === 'daily' ? 'Daily Sales' : period === 'weekly' ? 'Weekly Sales' : 'Monthly Sales'}
          </p>
          <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[#0F294A]">
            {formatPKR(summary.periodTotalSales)}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3">
          <p className="text-xs font-medium text-slate-500">Completed Bills</p>
          <p className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-900">
            {summary.periodBillCount.toLocaleString('en-PK')}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3">
          <p className="text-xs font-medium text-slate-500">Period Discounts</p>
          <p className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-900">
            {formatPKR(summary.periodDiscount)}
          </p>
        </div>
      </div>

      {/* Active Point Info Strip */}
      <div className="mt-4 flex min-h-[24px] items-center justify-between text-xs text-slate-600">
        {activePoint ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-semibold text-slate-900">{activePoint.fullLabel}</span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span className="font-mono font-semibold tabular-nums text-[#0F294A]">
              {formatPKR(activePoint.salesAmount)}
            </span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span className="font-mono tabular-nums">
              {activePoint.billCount} {activePoint.billCount === 1 ? 'bill' : 'bills'}
            </span>
          </div>
        ) : (
          <span className="text-slate-500">Hover or tap any bar to inspect date and sales amount (PKR).</span>
        )}
      </div>

      {/* Responsive SVG Bar Chart */}
      {summary.periodBillCount === 0 ? (
        <div className="mt-3 flex h-56 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 text-center text-sm text-slate-500">
          No completed sales recorded for {summary.periodLabel}.
        </div>
      ) : (
        <div className="mt-3 w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            className="h-64 w-full min-w-[520px]"
            role="img"
            aria-label={`Sales overview bar chart for ${summary.periodLabel}`}
          >
            {/* Horizontal Gridlines & PKR Y-Axis Labels */}
            {ticks.map((tickVal) => {
              const ratio = maxVal > 0 ? tickVal / maxVal : 0;
              const y = padTop + plotHeight - ratio * plotHeight;
              return (
                <g key={tickVal}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={svgWidth - padRight}
                    y2={y}
                    stroke="#E2E8F0"
                    strokeDasharray={tickVal === 0 ? undefined : '3 3'}
                    strokeWidth={1}
                  />
                  <text
                    x={padLeft - 8}
                    y={y + 4}
                    textAnchor="end"
                    fontSize={10}
                    fill="#64748B"
                    fontFamily="var(--font-mono)"
                  >
                    {tickVal >= 1000 ? `${Math.round(tickVal).toLocaleString('en-PK')}` : String(Math.round(tickVal))}
                  </text>
                </g>
              );
            })}

            {/* Y-axis unit caption */}
            <text x={8} y={padTop + 10} fontSize={10} fontWeight={600} fill="#0F294A">
              PKR
            </text>

            {/* Bars & X-Axis Labels */}
            {summary.chartPoints.map((point, index) => {
              const ratio = maxVal > 0 ? point.salesAmount / maxVal : 0;
              const barHeight = point.salesAmount > 0 ? Math.max(4, ratio * plotHeight) : 0;
              const xCenter = padLeft + index * slotWidth + slotWidth / 2;
              const x = xCenter - barWidth / 2;
              const y = padTop + plotHeight - barHeight;
              const isHovered = hoveredIndex === index;

              return (
                <g
                  key={point.key}
                  onMouseEnter={() => setHoveredIndex(index)}
                  onMouseLeave={() => setHoveredIndex(null)}
                  onClick={() => setHoveredIndex(index)}
                  className="cursor-pointer"
                >
                  {/* Transparent hit target across full slot */}
                  <rect
                    x={padLeft + index * slotWidth}
                    y={padTop}
                    width={slotWidth}
                    height={plotHeight + 24}
                    fill="transparent"
                  />

                  {barHeight > 0 && (
                    <rect
                      x={x}
                      y={y}
                      width={barWidth}
                      height={barHeight}
                      rx={3}
                      fill={isHovered ? '#1D4ED8' : '#0F294A'}
                    />
                  )}

                  {point.label && (
                    <text
                      x={xCenter}
                      y={padTop + plotHeight + 18}
                      textAnchor="middle"
                      fontSize={10}
                      fill={isHovered ? '#0F294A' : '#64748B'}
                      fontWeight={isHovered ? 600 : 400}
                    >
                      {point.label}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      )}
    </section>
  );
}
