import { ArrowUpRight, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Alert } from '../Alert';
import { Button } from '../Button';
import { SelectField } from '../SelectField';
import { ProvenanceBar } from '../../features/ym29/components/ProvenanceBar';
import '../../features/ym29/ym29.css';
import { MarketInsightsCard } from './MarketInsightsCard';
import { WeatherContextCard } from './WeatherContextCard';
import { useDashboardInsights } from './useDashboardInsights';

export interface DashboardInsightsSectionProps {
  role: 'farmer' | 'buyer';
  externalCropId?: string;
  externalDistrict?: string;
  cropFilterOptions?: { value: string; label: string }[];
  districtFilterOptions?: { value: string; label: string }[];
  onExternalCropChange?: (value: string) => void;
  onExternalDistrictChange?: (value: string) => void;
  filterDisabled?: boolean;
  detailsPath: string;
  compact?: boolean;
  /**
   * Layout for the two insight cards (demand/price + weather).
   * `'two-col'` renders them side by side, `'stack'` vertically.
   * Defaults to the existing behaviour — stacked when `compact`, two columns otherwise —
   * so callers that omit it (e.g. the Buyer Dashboard) are unaffected.
   * Layout only: data fetching, filters and card behaviour are unchanged.
   */
  cardsLayout?: 'stack' | 'two-col';
}

export function DashboardInsightsSection({
  role,
  externalCropId,
  externalDistrict,
  cropFilterOptions,
  districtFilterOptions,
  onExternalCropChange,
  onExternalDistrictChange,
  filterDisabled = false,
  detailsPath,
  compact = false,
  cardsLayout,
}: DashboardInsightsSectionProps) {
  const {
    reference,
    data,
    crop,
    district,
    grade,
    demoMode,
    loading,
    error,
    selectionIncomplete,
    setCrop,
    setDistrict,
    setGrade,
    setDemoMode,
    refresh,
  } = useDashboardInsights({
    externalCropId,
    externalDistrict,
  });

  const cropOptions = (reference?.crops || []).map((c) => ({
    value: c.name,
    label: c.name,
  }));
  const districtOptions = (reference?.districts || []).map((d) => ({
    value: d.name,
    label: d.name,
  }));
  const gradeOptions = (reference?.grades || []).map((g) => ({
    value: g.name,
    label: g.name,
  }));

  const activeCropName = data?.selection.crop.name || crop;
  const activeDistrictName = data?.selection.district || district;
  const activeGradeName = data?.selection.grade.name || grade;

  const queryParams = new URLSearchParams();
  if (activeCropName) queryParams.set('crop', activeCropName);
  if (activeDistrictName) queryParams.set('district', activeDistrictName);
  if (activeGradeName) queryParams.set('grade', activeGradeName);
  queryParams.set('demo', demoMode ? 'true' : 'false');
  const fullDetailsPath = `${detailsPath}?${queryParams.toString()}`;

  const resolvedCropOptions = cropFilterOptions ?? cropOptions;
  const resolvedDistrictOptions = districtFilterOptions ?? districtOptions;
  const selectedCropValue = onExternalCropChange ? (externalCropId ?? '') : crop;
  const selectedDistrictValue = onExternalDistrictChange ? (externalDistrict ?? '') : district;
  const handleCropSelect = (value: string) => {
    if (onExternalCropChange) onExternalCropChange(value);
    else setCrop(value);
  };
  const handleDistrictSelect = (value: string) => {
    if (onExternalDistrictChange) onExternalDistrictChange(value);
    else setDistrict(value);
  };
  const isFilterDisabled = loading || filterDisabled;
  // Card row layout: `cardsLayout` wins when supplied, otherwise keep the historic
  // behaviour (stacked when `compact`, two columns otherwise).
  const cardsAreTwoCol = cardsLayout ? cardsLayout === 'two-col' : !compact;

  return (
    <section className="ym29-stack" style={{ gap: 16 }} aria-label="Market and weather insights">
      <div className="ym29-header-row">
        <div className="ym29-header-copy">
          <h3 style={{ fontSize: 16, fontWeight: 700, color: 'var(--text)', margin: 0 }}>
            Market &amp; Weather Insights
          </h3>
          <p style={{ margin: '4px 0 0' }}>
            7-day demand forecast, observed price range, and separate operational weather context.
          </p>
          {data && (
            <ProvenanceBar
              status={data.status}
              dataDate={data.data_date}
              method={data.method}
              generatedAt={data.generated_at}
              isDemo={data.is_demo}
              isSampleWeather={data.weather.is_sample}
            />
          )}
        </div>

        <div className="ym29-header-actions">
          <div className="ym29-mode-toggle" role="group" aria-label="Insights data source mode">
            <button type="button" aria-pressed={!demoMode} onClick={() => setDemoMode(false)}>
              Live DB
            </button>
            <button type="button" aria-pressed={demoMode} onClick={() => setDemoMode(true)}>
              Demo preview
            </button>
          </div>
          <Button variant="outline" onClick={refresh} disabled={loading || selectionIncomplete}>
            <RefreshCw size={14} aria-hidden="true" />
            Refresh
          </Button>
          <Link to={fullDetailsPath}>
            <Button variant="outline">
              Full insights
              <ArrowUpRight size={14} aria-hidden="true" />
            </Button>
          </Link>
        </div>
      </div>

      {reference && !reference.db_connected && (
        <Alert type="warning">
          Market database is not connected. Showing clearly labelled Demo preview data.
        </Alert>
      )}

      {demoMode && (
        <Alert type="info">
          Demo preview active — forecast and price figures are labelled <strong>Demo data</strong>.
        </Alert>
      )}

      {(resolvedCropOptions.length > 0 || resolvedDistrictOptions.length > 0 || gradeOptions.length > 0) && (
        <div className="ym29-filter-grid">
          {resolvedCropOptions.length > 0 && (
            <SelectField
              label="Crop"
              value={selectedCropValue}
              options={resolvedCropOptions}
              disabled={isFilterDisabled}
              onChange={(e) => handleCropSelect(e.target.value)}
            />
          )}
          {resolvedDistrictOptions.length > 0 && (
            <SelectField
              label="District"
              value={selectedDistrictValue}
              options={resolvedDistrictOptions}
              disabled={isFilterDisabled}
              onChange={(e) => handleDistrictSelect(e.target.value)}
            />
          )}
          {gradeOptions.length > 0 && (
            <SelectField
              label={role === 'buyer' ? 'Price grade' : 'Grade'}
              value={grade}
              options={gradeOptions}
              disabled={loading}
              onChange={(e) => setGrade(e.target.value)}
            />
          )}
        </div>
      )}

      {selectionIncomplete ? (
        <Alert type="info">
          Select a specific <strong>Crop</strong> and <strong>District</strong> above to view YM29 7-day demand forecast, observed price range, and operational weather context. Harvest Matching below continues to show all available stock.
        </Alert>
      ) : (
        <div className={cardsAreTwoCol ? 'ym29-two-col' : 'ym29-stack'} style={cardsAreTwoCol ? undefined : { gap: 14 }}>
          <MarketInsightsCard
            data={data}
            loading={loading}
            error={error}
            demoMode={demoMode}
            compact={compact}
            onRetry={refresh}
            onEnableDemo={() => setDemoMode(true)}
          />
          <WeatherContextCard
            weather={data?.weather || null}
            status={data?.status}
            loading={loading}
            error={error}
            onRetry={refresh}
          />
        </div>
      )}
    </section>
  );
}
