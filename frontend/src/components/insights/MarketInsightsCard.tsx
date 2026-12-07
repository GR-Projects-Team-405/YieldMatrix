import { ContentCard } from '../ContentCard';
import { DemandForecastChart } from '../../features/ym29/components/DemandForecastChart';
import { InsightStatePanel } from '../../features/ym29/components/InsightStatePanel';
import { PriceRangeBar } from '../../features/ym29/components/PriceRangeBar';
import { ReasonList } from '../../features/ym29/components/ReasonList';
import { formatColomboDate, formatKg } from '../../features/ym29/formatters';
import type { MarketInsightsResponse } from '../../features/ym29/types';

export interface MarketInsightsCardProps {
  data: MarketInsightsResponse | null;
  loading: boolean;
  error: string | null;
  demoMode: boolean;
  compact?: boolean;
  onRetry: () => void;
  onEnableDemo?: () => void;
}

export function MarketInsightsCard({
  data,
  loading,
  error,
  demoMode,
  compact = false,
  onRetry,
  onEnableDemo,
}: MarketInsightsCardProps) {
  const selectionLabel = data
    ? `${data.selection.crop.name} · ${data.selection.grade.name} · ${data.selection.district}`
    : 'Demand forecast & observed price range';

  return (
    <ContentCard
      title="7-Day Demand & Price Insights"
      subtitle={`${selectionLabel}${data?.is_demo ? ' · DEMO DATA' : ''}`}
    >
      {loading && (
        <div className="ym29-skeleton" role="status">
          Loading demand forecast and price insights…
        </div>
      )}

      {!loading && error && (
        <InsightStatePanel
          status="error"
          description={error}
          actionLabel={!demoMode && onEnableDemo ? 'Preview Demo Data' : 'Retry'}
          onAction={!demoMode && onEnableDemo ? onEnableDemo : onRetry}
        />
      )}

      {!loading && !error && !data && (
        <InsightStatePanel
          status="empty"
          description="No market insights are available for this selection yet."
          actionLabel={!demoMode && onEnableDemo ? 'Preview Demo Data' : undefined}
          onAction={!demoMode && onEnableDemo ? onEnableDemo : undefined}
        />
      )}

      {!loading && !error && data && (
        <div className="ym29-stack" style={{ gap: 18 }}>
          <div>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                marginBottom: 10,
              }}
            >
              <strong style={{ fontSize: 14, color: 'var(--text)' }}>
                7-Day Demand Forecast
              </strong>
              <span className="ym29-chip">
                {data.forecast.published_method_label || data.forecast.method}
              </span>
            </div>

            {data.forecast.status === 'available' && data.forecast.series.length > 0 ? (
              <div className="ym29-stack" style={{ gap: 10 }}>
                <DemandForecastChart
                  series={data.forecast.series}
                  peakDay={data.forecast.peak_day}
                  cropName={data.selection.crop.name}
                  district={data.selection.district}
                  compact
                />
                <div className="ym29-note-box">
                  <div>
                    <strong>Model outlook ({formatColomboDate(data.forecast.data_date)}):</strong>{' '}
                    {data.forecast.explanation}
                  </div>
                  <div style={{ marginTop: 6, fontSize: 12 }}>
                    Projected 7-day total:{' '}
                    <strong>{formatKg(data.forecast.total_projected_kg)}</strong>
                    {data.forecast.model_mae_kg !== null && (
                      <> · Holdout MAE: {formatKg(data.forecast.model_mae_kg, 1)}</>
                    )}
                    {data.forecast.limitations && (
                      <div style={{ marginTop: 4 }}>{data.forecast.limitations}</div>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <InsightStatePanel
                status={data.forecast.status}
                description={data.forecast.explanation}
                actionLabel={!demoMode && onEnableDemo ? 'Preview Demo Data' : undefined}
                onAction={!demoMode && onEnableDemo ? onEnableDemo : undefined}
              />
            )}
          </div>

          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 16 }}>
            <div style={{ marginBottom: 8 }}>
              <strong style={{ fontSize: 14, color: 'var(--text)' }}>
                Observed Price Range
              </strong>
            </div>
            <PriceRangeBar price={data.price_stats} />
          </div>

          {data.reasons.length > 0 && (
            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 16 }}>
              {compact ? (
                <details>
                  <summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>
                    Rule-based &amp; evidence breakdown ({data.reasons.length})
                  </summary>
                  <div style={{ marginTop: 10 }}>
                    <ReasonList reasons={data.reasons} />
                  </div>
                </details>
              ) : (
                <>
                  <div style={{ marginBottom: 10 }}>
                    <strong style={{ fontSize: 14, color: 'var(--text)' }}>
                      Rule-based &amp; evidence breakdown
                    </strong>
                  </div>
                  <ReasonList reasons={data.reasons} />
                </>
              )}
            </div>
          )}
        </div>
      )}
    </ContentCard>
  );
}
