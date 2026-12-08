import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchMarketInsights, fetchReferenceData } from '../../features/ym29/api';
import { extractApiError } from '../../features/ym29/formatters';
import type { MarketInsightsResponse, ReferenceDataResponse } from '../../features/ym29/types';

export interface UseDashboardInsightsOptions {
  externalCropId?: string;
  externalDistrict?: string;
  initialDemo?: boolean;
}

export interface UseDashboardInsightsResult {
  reference: ReferenceDataResponse | null;
  data: MarketInsightsResponse | null;
  crop: string;
  district: string;
  grade: string;
  demoMode: boolean;
  loading: boolean;
  error: string | null;
  selectionIncomplete: boolean;
  setCrop: (value: string) => void;
  setDistrict: (value: string) => void;
  setGrade: (value: string) => void;
  setDemoMode: (value: boolean) => void;
  refresh: () => void;
}

export function useDashboardInsights(
  options: UseDashboardInsightsOptions = {},
): UseDashboardInsightsResult {
  const { externalCropId, externalDistrict, initialDemo } = options;

  const [reference, setReference] = useState<ReferenceDataResponse | null>(null);
  const [referenceReady, setReferenceReady] = useState(false);

  const [crop, setCrop] = useState('');
  const [district, setDistrict] = useState('');
  const [grade, setGrade] = useState('');
  const [demoMode, setDemoMode] = useState<boolean>(Boolean(initialDemo));

  const [data, setData] = useState<MarketInsightsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const requestSeqRef = useRef(0);

  useEffect(() => {
    let active = true;

    fetchReferenceData()
      .then((ref) => {
        if (!active) return;
        setReference(ref);
        setCrop((prev) => prev || ref.crops[0]?.name || '');
        setDistrict((prev) => prev || ref.districts[0]?.name || '');
        setGrade((prev) => prev || ref.grades[0]?.name || '');
        if (initialDemo === undefined && !ref.db_connected) {
          setDemoMode(true);
        }
        setReferenceReady(true);
      })
      .catch((err) => {
        if (!active) return;
        setError(extractApiError(err, 'Unable to load market reference data.'));
        setLoading(false);
        setReferenceReady(true);
      });

    return () => {
      active = false;
    };
  }, [initialDemo]);

  const hasExternalCrop = externalCropId !== undefined;
  const hasExternalDistrict = externalDistrict !== undefined;
  const effectiveCropId = externalCropId?.trim() || '';
  const effectiveCrop = hasExternalCrop ? '' : crop;
  const effectiveDistrict = hasExternalDistrict ? externalDistrict?.trim() || '' : district;
  const effectiveGrade = grade;

  const selectionIncomplete =
    (hasExternalCrop && !effectiveCropId) || (hasExternalDistrict && !effectiveDistrict);

  useEffect(() => {
    if (!referenceReady) return;
    if (selectionIncomplete) {
      requestSeqRef.current += 1;
      setData(null);
      setError(null);
      setLoading(false);
      return;
    }
    if (!effectiveCropId && !effectiveCrop) {
      setLoading(false);
      return;
    }

    const seq = ++requestSeqRef.current;
    let active = true;

    setLoading(true);
    setError(null);

    fetchMarketInsights({
      ...(effectiveCropId ? { cropId: effectiveCropId } : { crop: effectiveCrop }),
      ...(effectiveDistrict ? { district: effectiveDistrict } : {}),
      ...(effectiveGrade ? { grade: effectiveGrade } : {}),
      demo: demoMode,
    })
      .then((res) => {
        if (!active || seq !== requestSeqRef.current) return;
        setData(res);
      })
      .catch((err) => {
        if (!active || seq !== requestSeqRef.current) return;
        setError(extractApiError(err, 'Unable to load market insights.'));
        setData(null);
      })
      .finally(() => {
        if (!active || seq !== requestSeqRef.current) return;
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [referenceReady, selectionIncomplete, effectiveCropId, effectiveCrop, effectiveDistrict, effectiveGrade, demoMode, reloadTick]);

  const refresh = useCallback(() => {
    setReloadTick((tick) => tick + 1);
  }, []);

  return {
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
  };
}
