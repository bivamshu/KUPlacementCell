import type { DocumentType } from './api/types';

export const DOCUMENT_TYPE_LABELS: Record<DocumentType, string> = {
  registration_certificate: 'Company registration certificate',
  pan_vat_certificate: 'PAN / VAT certificate',
  other: 'Other document',
};
