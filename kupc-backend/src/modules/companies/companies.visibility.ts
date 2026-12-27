import type { CompanyRecord } from '../../database/companies.repository';

/** Approved and not suspended: the only companies students may see or interact with. */
export function isCompanyVisible(company: CompanyRecord | null | undefined): company is CompanyRecord {
  return Boolean(company && company.verification_status === 'approved' && !company.suspended);
}
