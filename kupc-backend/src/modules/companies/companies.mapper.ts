import type { CompanyRecord } from '../../database/companies.repository';
import type { CompanyRequestRecord } from '../../database/companyRequests.repository';
import type {
  CompanyProfileDto,
  CompanyPublicCardDto,
  UpdateCompanyProfileInput,
  VerificationDocumentDto
} from './companies.types';
import type { UpdateCompanyProfileBody } from './companies.validation';

export function toCompanyProfileDto(company: CompanyRecord): CompanyProfileDto {
  return {
    id: company.id,
    company_name: company.company_name,
    website: company.website,
    industry: company.industry,
    description: company.description,
    logo_url: company.logo_url,
    verification_status: company.verification_status,
    verification_note: company.verification_note ?? null,
    verified_at: company.verified_at,
    created_at: company.created_at,
    updated_at: company.updated_at
  };
}

export function toCompanyPublicCardDto(company: CompanyRecord): CompanyPublicCardDto {
  return {
    id: company.id,
    company_name: company.company_name,
    website: company.website,
    industry: company.industry,
    description: company.description,
    logo_url: company.logo_url,
    created_at: company.created_at
  };
}

export function toVerificationDocumentDto(document: CompanyRequestRecord): VerificationDocumentDto {
  return {
    id: document.id,
    document_type: document.document_type,
    file_name: document.file_name ?? null,
    status: document.status,
    created_at: document.created_at,
    reviewed_at: document.reviewed_at ?? null
  };
}

/** Map validated snake_case PATCH body → camelCase service input. */
export function toUpdateCompanyProfileInput(body: UpdateCompanyProfileBody): UpdateCompanyProfileInput {
  const input: UpdateCompanyProfileInput = {};

  if (body.company_name !== undefined) input.companyName = body.company_name;
  if (body.website !== undefined) input.website = body.website;
  if (body.industry !== undefined) input.industry = body.industry;
  if (body.description !== undefined) input.description = body.description;

  return input;
}
