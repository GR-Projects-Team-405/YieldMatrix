import type {
  ListingStatus,
  ProduceCategory,
} from '../types/produce';

/** Standard user-facing copy when a produce listing has no backend image URL */
export const IMAGE_UNAVAILABLE_MESSAGE = 'Image cannot be shown';

/** Default number of items per page */
export const DEFAULT_PAGE_SIZE = 8;

/** Default debounce delay (ms) for My Produce search input */
export const SEARCH_DEBOUNCE_MS = 350;

/** Allowed listing lifecycle transitions matching backend VALID_LISTING_TRANSITIONS */
export const LISTING_STATUS_TRANSITIONS: Readonly<Record<ListingStatus, readonly ListingStatus[]>> = {
  draft: ['active', 'closed'],
  active: ['paused', 'closed'],
  paused: ['active', 'closed'],
  expired: ['closed'],
  closed: [],
};

export interface ListingStatusActionOption {
  targetStatus: ListingStatus;
  label: string;
  confirmTitle: string;
  confirmDescription: string;
  confirmLabel: string;
}

export function getAvailableListingStatusActions(
  currentStatus: ListingStatus,
  cropName: string
): ListingStatusActionOption[] {
  const allowedTargets = LISTING_STATUS_TRANSITIONS[currentStatus] || [];
  const actions: ListingStatusActionOption[] = [];

  if (allowedTargets.includes('active')) {
    const isDraft = currentStatus === 'draft';
    actions.push({
      targetStatus: 'active',
      label: isDraft ? 'Activate listing' : 'Resume listing',
      confirmTitle: isDraft ? `Activate ${cropName} listing?` : `Resume ${cropName} listing?`,
      confirmDescription: isDraft
        ? `Publishing this listing will make ${cropName} visible to buyers on the marketplace.`
        : `Resuming this listing will make ${cropName} visible to buyers again.`,
      confirmLabel: isDraft ? 'Activate' : 'Resume',
    });
  }

  if (allowedTargets.includes('paused')) {
    actions.push({
      targetStatus: 'paused',
      label: 'Pause listing',
      confirmTitle: `Pause ${cropName} listing?`,
      confirmDescription: `Pausing hides ${cropName} from new buyer orders while preserving any existing reservations and commitments.`,
      confirmLabel: 'Pause listing',
    });
  }

  if (allowedTargets.includes('closed')) {
    actions.push({
      targetStatus: 'closed',
      label: 'Archive listing',
      confirmTitle: `Archive ${cropName} listing?`,
      confirmDescription: `Archiving permanently closes this ${cropName} listing. Closed listings cannot be reopened.`,
      confirmLabel: 'Archive listing',
    });
  }

  return actions;
}

/** Status filter options for the SelectField dropdown */
export const STATUS_FILTER_OPTIONS = [
  { value: 'all', label: 'Status: All' },
  { value: 'active', label: 'Active' },
  { value: 'draft', label: 'Draft' },
  { value: 'paused', label: 'Paused' },
  { value: 'expired', label: 'Expired' },
  { value: 'closed', label: 'Closed' },
];

/** Category definitions matching the design pill bar */
export const CATEGORY_DEFINITIONS: Array<{
  key: ProduceCategory;
  label: string;
  iconName: 'grid' | 'vegetable' | 'fruit' | 'grain' | 'spice' | 'other';
}> = [
  { key: 'All', label: 'All', iconName: 'grid' },
  { key: 'Vegetables', label: 'Vegetables', iconName: 'vegetable' },
  { key: 'Fruits', label: 'Fruits', iconName: 'fruit' },
  { key: 'Grains', label: 'Grains', iconName: 'grain' },
  { key: 'Spices', label: 'Spices', iconName: 'spice' },
  { key: 'Others', label: 'Others', iconName: 'other' },
];
