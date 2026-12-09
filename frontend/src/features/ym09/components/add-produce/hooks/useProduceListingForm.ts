import { useEffect, useRef, useState } from 'react';
import {
  createProduceListing,
  deleteProduceImage,
  isRequestAbortedError,
  updateProduceListing,
  uploadProduceImageWorkflow,
  validateProduceImageFile,
} from '../../../services/produceApi';
import {
  fetchEligibleHarvestBatches,
  fetchFarmerFarms,
  isEligibleCreateBatch,
} from '../../../services/produceDependenciesApi';
import {
  areProduceFormStatesEqual,
  getInitialProduceFormState,
} from '../../../utils/produceFormDefaults';
import {
  calculateStockValidationBounds,
  getHarvestSourceLockState,
  validateProduceListingForm,
} from '../../../utils/produceFormValidation';
import type {
  AddProduceValidationErrors,
  FarmerFarmOption,
  HarvestBatchOption,
  ProduceListingFormState,
  ProduceListingView,
} from '../../../types/produce';

export interface UseProduceListingFormParams {
  mode: 'create' | 'edit';
  initialData?: ProduceListingFormState;
  existingListing?: ProduceListingView;
}

export interface UseProduceListingFormReturn {
  formState: ProduceListingFormState;
  errors: AddProduceValidationErrors;
  isSubmitting: boolean;
  submitError: string | null;
  showSuccessModal: boolean;
  activeImageUrl?: string;
  selectedImageFile: File | null;
  hasExistingImage: boolean;
  imageError: string | null;
  uploadProgress: number | null;
  isUploadingImage: boolean;
  isRemovingImage: boolean;
  availableFarms: FarmerFarmOption[];
  harvestBatches: HarvestBatchOption[];
  farmsLoading: boolean;
  batchesLoading: boolean;
  dependenciesLoading: boolean;
  dependencyNotice: string | null;
  dependencyError: string | null;
  isSourceLocked: boolean;
  lockReason?: string;
  minAvailableKg: number;
  maxAvailableKg?: number;
  estimatedValue: number;
  handleFarmChange: (farmId: string, farmName: string) => void;
  handleBatchChange: (batch: HarvestBatchOption) => void;
  handleQuantityChange: (totalQuantity: number | '') => void;
  handlePriceChange: (unitPrice: number | '') => void;
  handleFromDateChange: (availableFrom: string) => void;
  handleUntilDateChange: (availableUntil: string) => void;
  handleStatusChange: (status: 'active' | 'draft') => void;
  handleImageFileSelect: (file: File | null) => void;
  handleClearSelectedImage: () => void;
  handleRemoveExistingImage: () => Promise<void>;
  handleSubmit: (e: React.FormEvent<HTMLFormElement>) => Promise<void>;
  closeSuccessModal: () => void;
}

/**
 * Custom hook encapsulating state, validation, stock calculations,
 * source-lock enforcement, dependency loading, and submission lifecycle for ProduceListingForm.
 */
export function useProduceListingForm({
  mode,
  initialData,
  existingListing,
}: UseProduceListingFormParams): UseProduceListingFormReturn {
  const [availableFarms, setAvailableFarms] = useState<FarmerFarmOption[]>([]);
  const [harvestBatches, setHarvestBatches] = useState<HarvestBatchOption[]>([]);
  const [farmsLoading, setFarmsLoading] = useState<boolean>(mode === 'create');
  const [batchesLoading, setBatchesLoading] = useState<boolean>(mode === 'create');
  const [farmsNotice, setFarmsNotice] = useState<string | null>(null);
  const [batchesNotice, setBatchesNotice] = useState<string | null>(null);
  const [farmsError, setFarmsError] = useState<string | null>(null);
  const [batchesError, setBatchesError] = useState<string | null>(null);

  const [formState, setFormState] = useState<ProduceListingFormState>(() =>
    getInitialProduceFormState(mode, [], initialData)
  );
  const [errors, setErrors] = useState<AddProduceValidationErrors>({});
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [selectedImageFile, setSelectedImageFile] = useState<File | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | undefined>(undefined);
  const [persistedImageUrl, setPersistedImageUrl] = useState<string | undefined>(
    existingListing?.imageUrl
  );
  const [imageError, setImageError] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [isRemovingImage, setIsRemovingImage] = useState(false);

  const isDirtyRef = useRef(false);
  const isSubmittingRef = useRef(false);
  const pendingCreatedListingIdRef = useRef<string | null>(null);
  const currentEntityId = initialData?.listingId ?? existingListing?.id;
  const syncedContextRef = useRef<{
    mode: 'create' | 'edit';
    entityId?: string;
    initialData?: ProduceListingFormState;
  }>({
    mode,
    entityId: currentEntityId,
    initialData,
  });

  // Load active farms from YM07 in create mode
  useEffect(() => {
    if (mode !== 'create') {
      setFarmsLoading(false);
      setFarmsNotice(null);
      setFarmsError(null);
      return;
    }

    const controller = new AbortController();
    let active = true;

    async function loadFarms() {
      setFarmsLoading(true);
      setFarmsError(null);
      try {
        const result = await fetchFarmerFarms({ signal: controller.signal });
        if (!active || controller.signal.aborted) {
          return;
        }
        setAvailableFarms(result.items);
        setFarmsNotice(result.message ?? null);
      } catch (err: unknown) {
        if (!active || controller.signal.aborted || isRequestAbortedError(err)) {
          return;
        }
        setAvailableFarms([]);
        setFarmsNotice(null);
        setFarmsError(
          err instanceof Error && err.message
            ? err.message
            : 'Failed to load active farms from YM07.'
        );
      } finally {
        if (active && !controller.signal.aborted) {
          setFarmsLoading(false);
        }
      }
    }

    loadFarms();
    return () => {
      active = false;
      controller.abort();
    };
  }, [mode]);

  // Load eligible harvest batches from GET /api/ym09/eligible-batches, filtered by selected farmId
  useEffect(() => {
    if (mode !== 'create') {
      setBatchesLoading(false);
      setBatchesNotice(null);
      setBatchesError(null);
      return;
    }

    const controller = new AbortController();
    let active = true;

    async function loadEligibleBatches() {
      setBatchesLoading(true);
      setBatchesError(null);
      setBatchesNotice(null);
      try {
        const result = await fetchEligibleHarvestBatches({
          farmId: formState.farmId || undefined,
          signal: controller.signal,
        });
        if (!active || controller.signal.aborted) {
          return;
        }
        setHarvestBatches(result.items);
        setBatchesNotice(result.message ?? null);
      } catch (err: unknown) {
        if (!active || controller.signal.aborted || isRequestAbortedError(err)) {
          return;
        }
        setHarvestBatches([]);
        setBatchesNotice(null);
        setBatchesError(
          err instanceof Error && err.message
            ? err.message
            : 'Failed to load eligible harvest batches.'
        );
      } finally {
        if (active && !controller.signal.aborted) {
          setBatchesLoading(false);
        }
      }
    }

    loadEligibleBatches();
    return () => {
      active = false;
      controller.abort();
    };
  }, [mode, formState.farmId]);

  const dependenciesLoading = farmsLoading || batchesLoading;
  const dependencyNotice = [farmsNotice, batchesNotice].filter(Boolean).join(' ') || null;
  const dependencyError = [farmsError, batchesError].filter(Boolean).join(' ') || null;

  useEffect(() => {
    const prev = syncedContextRef.current;
    const modeChanged = prev.mode !== mode;
    const entityChanged = prev.entityId !== currentEntityId;
    const dataChanged = !areProduceFormStatesEqual(prev.initialData, initialData);

    if (modeChanged || entityChanged) {
      syncedContextRef.current = {
        mode,
        entityId: currentEntityId,
        initialData,
      };
      isDirtyRef.current = false;
      pendingCreatedListingIdRef.current = null;
      setFormState(getInitialProduceFormState(mode, [], initialData));
      setErrors({});
      setSubmitError(null);
      setShowSuccessModal(false);
      setSelectedImageFile(null);
      setLocalPreviewUrl(undefined);
      setPersistedImageUrl(existingListing?.imageUrl);
      setImageError(null);
      setUploadProgress(null);
      setIsUploadingImage(false);
      setIsRemovingImage(false);
      return;
    }

    if (dataChanged && initialData && !isDirtyRef.current) {
      syncedContextRef.current = {
        mode,
        entityId: currentEntityId,
        initialData,
      };
      setFormState({ ...initialData });
      setErrors({});
      setSubmitError(null);
    }
  }, [mode, currentEntityId, initialData, existingListing?.imageUrl]);

  useEffect(() => {
    setPersistedImageUrl(existingListing?.imageUrl);
  }, [existingListing?.id, existingListing?.imageUrl]);

  useEffect(() => {
    return () => {
      if (localPreviewUrl && localPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(localPreviewUrl);
      }
    };
  }, [localPreviewUrl]);

  const { activeHolds, isSourceLocked, lockReason } = getHarvestSourceLockState(
    mode,
    existingListing
  );

  const currentBatch = harvestBatches.find((b) => b.id === formState.batchId);

  const { minAvailableKg, maxAvailableKg } = calculateStockValidationBounds({
    mode,
    existingListing,
    currentBatch,
    activeHolds,
  });

  const activeImageUrl = localPreviewUrl || persistedImageUrl;
  const hasExistingImage = Boolean(persistedImageUrl);

  const estimatedValue =
    typeof formState.totalQuantity === 'number' && typeof formState.unitPrice === 'number'
      ? formState.totalQuantity * formState.unitPrice
      : 0;

  const clearErrorFields = (fields: Array<keyof AddProduceValidationErrors>) => {
    setErrors((prev) => {
      const hasAny = fields.some((field) => prev[field] !== undefined);
      if (!hasAny) return prev;
      const next = { ...prev };
      fields.forEach((field) => {
        delete next[field];
      });
      return next;
    });
  };

  const handleFarmChange = (farmId: string, farmName: string) => {
    if (isSourceLocked) return;
    isDirtyRef.current = true;
    setFormState((prev) => {
      const isSameFarm = prev.farmId === farmId;
      return {
        ...prev,
        farmId,
        farmName,
        batchId: isSameFarm ? prev.batchId : '',
        batchNumber: isSameFarm ? prev.batchNumber : '',
        cropId: isSameFarm ? prev.cropId : '',
        cropName: isSameFarm ? prev.cropName : '',
        category: isSameFarm ? prev.category : 'Vegetables',
        gradeId: isSameFarm ? prev.gradeId : '',
        gradeName: isSameFarm ? prev.gradeName : '',
        totalQuantity: isSameFarm ? prev.totalQuantity : '',
      };
    });
    clearErrorFields(['farmId', 'batchId', 'cropId', 'gradeId']);
  };

  const handleBatchChange = (batch: HarvestBatchOption) => {
    if (isSourceLocked) return;
    if (!isEligibleCreateBatch(batch)) {
      setErrors((prev) => ({
        ...prev,
        batchId: 'Selected harvest batch is not eligible for listing.',
      }));
      return;
    }
    if (formState.farmId && batch.farmId !== formState.farmId) {
      setErrors((prev) => ({
        ...prev,
        batchId: 'Selected harvest batch belongs to a different farm.',
      }));
      return;
    }
    if (availableFarms.length > 0 && !availableFarms.some((farm) => farm.id === batch.farmId)) {
      setErrors((prev) => ({
        ...prev,
        batchId: 'Selected harvest batch does not belong to an active farm on your account.',
      }));
      return;
    }
    isDirtyRef.current = true;

    setFormState((prev) => ({
      ...prev,
      batchId: batch.id,
      batchNumber: batch.batchNumber,
      farmId: batch.farmId,
      farmName: batch.farmName,
      cropId: batch.cropId,
      cropName: batch.cropName,
      category: batch.category,
      gradeId: batch.gradeId,
      gradeName: batch.gradeName,
      totalQuantity:
        typeof prev.totalQuantity === 'number' && prev.totalQuantity <= batch.availableStockKg
          ? prev.totalQuantity
          : batch.availableStockKg,
    }));
    clearErrorFields(['batchId', 'farmId', 'cropId', 'gradeId', 'totalQuantity']);
  };

  const handleQuantityChange = (totalQuantity: number | '') => {
    isDirtyRef.current = true;
    setFormState((prev) => ({ ...prev, totalQuantity }));
    clearErrorFields(['totalQuantity']);
  };

  const handlePriceChange = (unitPrice: number | '') => {
    isDirtyRef.current = true;
    setFormState((prev) => ({ ...prev, unitPrice }));
    clearErrorFields(['unitPrice']);
  };

  const handleFromDateChange = (availableFrom: string) => {
    isDirtyRef.current = true;
    setFormState((prev) => ({ ...prev, availableFrom }));
    clearErrorFields(['availableFrom']);
  };

  const handleUntilDateChange = (availableUntil: string) => {
    isDirtyRef.current = true;
    setFormState((prev) => ({ ...prev, availableUntil }));
    clearErrorFields(['availableUntil']);
  };

  const handleStatusChange = (status: 'active' | 'draft') => {
    if (mode !== 'create') return;
    isDirtyRef.current = true;
    setFormState((prev) => ({ ...prev, status }));
  };

  const handleImageFileSelect = (file: File | null) => {
    if (!file) return;
    const validationErr = validateProduceImageFile(file);
    if (validationErr) {
      setSelectedImageFile(null);
      setLocalPreviewUrl(undefined);
      setImageError(validationErr);
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    setSelectedImageFile(file);
    setLocalPreviewUrl(previewUrl);
    setImageError(null);
    setUploadProgress(null);
    setSubmitError(null);
  };

  const handleClearSelectedImage = () => {
    setSelectedImageFile(null);
    setLocalPreviewUrl(undefined);
    setImageError(null);
    setUploadProgress(null);
  };

  const handleRemoveExistingImage = async () => {
    const targetListingId =
      mode === 'edit' ? existingListing?.id : pendingCreatedListingIdRef.current;
    if (!targetListingId || isRemovingImage || isSubmittingRef.current) {
      return;
    }

    setIsRemovingImage(true);
    setImageError(null);
    setSubmitError(null);
    try {
      await deleteProduceImage(targetListingId);
      setPersistedImageUrl(undefined);
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.message ? err.message : 'Failed to remove produce image.';
      setImageError(msg);
      setSubmitError(msg);
    } finally {
      setIsRemovingImage(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmittingRef.current) {
      return;
    }

    const validationErrors = validateProduceListingForm(
      formState,
      { minAvailableKg, maxAvailableKg },
      mode
    );
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    isSubmittingRef.current = true;
    setIsSubmitting(true);
    setSubmitError(null);
    setImageError(null);

    try {
      let savedListing: ProduceListingView;
      if (mode === 'edit') {
        if (!existingListing) {
          throw new Error('Existing listing context is required to update this produce listing.');
        }
        savedListing = await updateProduceListing(existingListing.id, formState);
      } else if (pendingCreatedListingIdRef.current) {
        savedListing = await updateProduceListing(pendingCreatedListingIdRef.current, formState);
      } else {
        savedListing = await createProduceListing(formState);
        pendingCreatedListingIdRef.current = savedListing.id;
      }

      if (selectedImageFile) {
        setIsUploadingImage(true);
        setUploadProgress(0);
        try {
          const uploaded = await uploadProduceImageWorkflow(
            savedListing.id,
            selectedImageFile,
            (pct) => setUploadProgress(pct)
          );
          setPersistedImageUrl(uploaded.imageUrl ?? undefined);
          setSelectedImageFile(null);
          setLocalPreviewUrl(undefined);
          setUploadProgress(100);
        } finally {
          setIsUploadingImage(false);
        }
      }

      pendingCreatedListingIdRef.current = null;
      setFormState((prev) => ({
        ...prev,
        listingId: savedListing.id,
        status: savedListing.status,
      }));
      setShowSuccessModal(true);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save produce listing';
      if (selectedImageFile && pendingCreatedListingIdRef.current && mode === 'create') {
        const retryMsg = `Your listing was saved, but image upload failed: ${msg}. You can retry uploading without creating a duplicate listing.`;
        setSubmitError(retryMsg);
        setImageError(msg);
      } else {
        setSubmitError(msg);
        if (selectedImageFile) {
          setImageError(msg);
        }
      }
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const closeSuccessModal = () => {
    setShowSuccessModal(false);
  };

  return {
    formState,
    errors,
    isSubmitting,
    submitError,
    showSuccessModal,
    activeImageUrl,
    selectedImageFile,
    hasExistingImage,
    imageError,
    uploadProgress,
    isUploadingImage,
    isRemovingImage,
    availableFarms,
    harvestBatches,
    farmsLoading,
    batchesLoading,
    dependenciesLoading,
    dependencyNotice,
    dependencyError,
    isSourceLocked,
    lockReason,
    minAvailableKg,
    maxAvailableKg,
    estimatedValue,
    handleFarmChange,
    handleBatchChange,
    handleQuantityChange,
    handlePriceChange,
    handleFromDateChange,
    handleUntilDateChange,
    handleStatusChange,
    handleImageFileSelect,
    handleClearSelectedImage,
    handleRemoveExistingImage,
    handleSubmit,
    closeSuccessModal,
  };
}
