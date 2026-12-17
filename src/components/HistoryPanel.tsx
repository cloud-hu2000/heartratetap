"use client";

import { HistoryEntry } from "@/lib/types";
import { formatTimestamp } from "@/lib/heart-rate-utils";
import { COPY } from "@/lib/constants";
import { HISTORY_PAGE_SIZE } from "@/lib/heart-rate-constants";

interface HistoryPanelProps {
  lang: "en" | "es";
  history: HistoryEntry[];
  historyPage: number;
  pagedHistory: HistoryEntry[];
  totalHistoryPages: number;
  clampedHistoryPage: number;
  trendLabel: string | null;
  chartData: {
    chartSource: HistoryEntry[];
    hasChart: boolean;
    chartBpms: number[];
    chartMin: number;
    chartMax: number;
    chartRange: number;
  };
  onExportHistory: () => void;
  onClearHistory: () => void;
  onSetHistoryPage: (page: number) => void;
}

export default function HistoryPanel({
  lang,
  history,
  historyPage,
  pagedHistory,
  totalHistoryPages,
  clampedHistoryPage,
  trendLabel,
  chartData,
  onExportHistory,
  onClearHistory,
  onSetHistoryPage
}: HistoryPanelProps) {
  const t = COPY[lang] as typeof COPY[keyof typeof COPY];

  const sparkPoints = chartData.hasChart
    ? chartData.chartSource.map((entry, index) => {
        const x = (index / Math.max(chartData.chartSource.length - 1, 1)) * 240;
        const normalized = (entry.bpm - chartData.chartMin) / chartData.chartRange;
        const y = 38 - normalized * 30;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
    : [];

  return (
    <section className="panel history-panel history-card" aria-label={t.historyTitle}>
      <div className="history-header">
        <h2 className="card-title">{t.historyTitle}</h2>
        {history.length > 0 && (
          <div className="history-controls">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onExportHistory}
              title={t.exportHistoryTitle}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              <span>{t.exportHistory}</span>
            </button>
            <button
              type="button"
              className="btn btn-danger-ghost btn-sm"
              onClick={onClearHistory}
              title={t.clearHistoryTitle}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polyline points="3 6 5 6 21 6" />
                <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                <path d="M10 11v6" />
                <path d="M14 11v6" />
              </svg>
              <span>{t.clearHistory}</span>
            </button>
          </div>
        )}
      </div>

      {history.length === 0 && (
        <div className="history-empty">
          <span className="history-empty-icon" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="9" />
              <polyline points="12 7 12 12 15 14" />
            </svg>
          </span>
          <span>{t.historyEmpty}</span>
        </div>
      )}

      {history.length > 0 && (
        <>
          {trendLabel && (
            <div className="history-header-row">
              <p className="history-trend">{trendLabel}</p>
            </div>
          )}

          {chartData.hasChart && (
            <div className="sparkline-box">
              <svg viewBox="0 0 240 46" preserveAspectRatio="none" aria-hidden="true">
                <defs>
                  <linearGradient id="hrtSparkGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.24" />
                    <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <polygon
                  fill="url(#hrtSparkGrad)"
                  points={`0,46 ${sparkPoints.join(" ")} 240,46`}
                />
                <polyline
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={sparkPoints.join(" ")}
                />
              </svg>
              <div className="sparkline-caption tnum">
                <span>{t.lastReadings} {chartData.chartSource.length} {t.lockedReadings}</span>
                <span>{chartData.chartMin}–{chartData.chartMax} {t.bpmUnit}</span>
              </div>
            </div>
          )}

          <ul className="history-list">
            {pagedHistory.map((entry) => (
              <li key={entry.id} className="history-item">
                <div className="history-bpm tnum">
                  {entry.bpm}
                  <span> {t.bpmUnit}</span>
                </div>
                <p className="history-meta tnum">
                  {entry.context === "sport" ? t.historyMetaWorkout : t.historyMetaRest} •{" "}
                  {formatTimestamp(entry.timestamp, lang)}
                </p>
              </li>
            ))}
          </ul>

          {history.length > HISTORY_PAGE_SIZE && (
            <div className="history-pagination">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={clampedHistoryPage === 0}
                onClick={() => onSetHistoryPage(Math.max(historyPage - 1, 0))}
              >
                {t.historyNewer}
              </button>
              <span className="history-page-label tnum">
                {t.historyPage} {clampedHistoryPage + 1} {t.historyOf} {totalHistoryPages}
              </span>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={clampedHistoryPage >= totalHistoryPages - 1}
                onClick={() =>
                  onSetHistoryPage(Math.min(historyPage + 1, Math.max(totalHistoryPages - 1, 0)))
                }
              >
                {t.historyOlder}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
