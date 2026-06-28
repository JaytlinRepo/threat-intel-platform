/** Platform-wide vulnerability reference corpora — not tenant connectors. */

export interface CveRecord {
  cveId: string;
  description: string;
  cvssV3Score?: number;
  cvssV3Severity?: string;
  publishedAt?: string;
  lastModifiedAt?: string;
  cweIds?: string[];
  vendorProject?: string;
  product?: string;
}

export interface CisaKevEntry {
  cveId: string;
  vendorProject: string;
  product: string;
  vulnerabilityName: string;
  dateAdded: string;
  shortDescription: string;
  requiredAction: string;
  dueDate: string;
  knownRansomwareCampaignUse?: string;
  notes?: string;
}

export interface EpssScore {
  cveId: string;
  epss: number;
  percentile: number;
  scoreDate: string;
}

export interface CvePlatformSnapshot {
  cveId: string;
  nvd?: CveRecord;
  kev?: CisaKevEntry;
  epss?: EpssScore;
}

export interface PlatformFeedSyncSummary {
  syncedAt: string;
  kevCount: number;
  epssCount: number;
  nvdCount: number;
  kevFetched: boolean;
  epssFetched: boolean;
  errors: string[];
}
