import { ContentCard } from '../ContentCard';
import { InsightStatePanel } from '../../features/ym29/components/InsightStatePanel';
import { WeatherStrip } from '../../features/ym29/components/WeatherStrip';
import type { InsightStatus, WeatherPayload } from '../../features/ym29/types';

export interface WeatherContextCardProps {
  weather: WeatherPayload | null;
  status?: InsightStatus;
  loading: boolean;
  error: string | null;
  onRetry?: () => void;
}

export function WeatherContextCard({
  weather,
  status,
  loading,
  error,
  onRetry,
}: WeatherContextCardProps) {
  const subtitle = weather
    ? `${weather.hub_label || weather.district} · Operational context only (separate from demand forecast)`
    : 'Operational & transit weather context';

  return (
    <ContentCard title="5-Day Weather & Transit Context" subtitle={subtitle}>
      {loading && (
        <div className="ym29-skeleton" role="status">
          Loading weather context…
        </div>
      )}

      {!loading && error && (
        <InsightStatePanel
          status="error"
          title="Weather context unavailable"
          description={error}
          actionLabel={onRetry ? 'Retry' : undefined}
          onAction={onRetry}
        />
      )}

      {!loading && !error && !weather && (
        <InsightStatePanel
          status={status || 'service_unavailable'}
          title="Weather context unavailable"
          description="Operational weather data is currently unavailable for this district."
        />
      )}

      {!loading && !error && weather && (
        <div className="ym29-stack" style={{ gap: 12 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <span className="ym29-chip">
              Transit risk: {weather.risk_level}
            </span>
            {weather.context_only && (
              <span className="ym29-chip">
                Context only · Does not modify forecast
              </span>
            )}
          </div>
          <WeatherStrip weather={weather} />
        </div>
      )}
    </ContentCard>
  );
}
