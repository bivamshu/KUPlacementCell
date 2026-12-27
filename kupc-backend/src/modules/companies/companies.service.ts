import { randomUUID } from 'crypto';
import type { Express } from 'express';
import { documentStorage } from '../../config/documentStorage';
import {
  buildProfileImageObjectPath,
  getProfileImageBucket,
  objectPathFromPublicUrl,
  profileImageStorage
} from '../../config/profileImageStorage';
import { companiesRepository } from '../../database/companies.repository';
import { companyRequestsRepository } from '../../database/companyRequests.repository';
import { authUserCache } from '../../middleware/authUserCache';
import { detectDocumentType } from '../../middleware/companyDocumentUpload';
import { assertValidImageBuffer } from '../../middleware/profileImageUpload';
import { AppError } from '../../utils/AppError';
import { logger } from '../../utils/logger';
import { companyNotFoundError } from './companies.errors';
import { toCompanyProfileDto, toCompanyPublicCardDto, toVerificationDocumentDto } from './companies.mapper';
import type {
  CompanyProfileDto,
  CompanyPublicCardDto,
  UpdateCompanyProfileInput,
  VerificationDocumentDto
} from './companies.types';
import { isCompanyVisible } from './companies.visibility';

const MAX_PENDING_DOCUMENTS = 10;

export const companiesService = {
  async getMe(userId: string): Promise<CompanyProfileDto> {
    const company = await companiesRepository.findByUserId(userId);

    if (!company) {
      throw companyNotFoundError();
    }

    return toCompanyProfileDto(company);
  },

  async updateMe(userId: string, input: UpdateCompanyProfileInput): Promise<CompanyProfileDto> {
    const existing = await companiesRepository.findByUserId(userId);

    if (!existing) {
      throw companyNotFoundError();
    }

    const updated = await companiesRepository.updateProfile(userId, input);
    return toCompanyProfileDto(updated);
  },

  async uploadLogo(userId: string, file?: Express.Multer.File): Promise<CompanyProfileDto> {
    if (!file) {
      throw new AppError('Image file is required', 400, 'VALIDATION_ERROR');
    }

    assertValidImageBuffer(file.buffer);

    const company = await companiesRepository.findByUserId(userId);

    if (!company) {
      throw companyNotFoundError();
    }

    const objectPath = buildProfileImageObjectPath(userId, file.mimetype);

    let publicUrl: string;
    try {
      publicUrl = await profileImageStorage.uploadImage('logo', objectPath, file.buffer, file.mimetype);
    } catch (error) {
      logger.error('Failed to store logo', error, { userId });
      throw new AppError('Failed to store logo image', 500, 'STORAGE_UPLOAD_FAILED');
    }

    const updated = await companiesRepository.updateProfile(userId, { logoUrl: publicUrl });

    // Best-effort cleanup of the previous logo; never fail the request.
    if (company.logo_url) {
      const previousPath = objectPathFromPublicUrl(company.logo_url, getProfileImageBucket('logo'));
      if (previousPath) {
        await profileImageStorage.deleteObject('logo', previousPath).catch(() => undefined);
      }
    }

    return toCompanyProfileDto(updated);
  },

  async listDocuments(userId: string): Promise<VerificationDocumentDto[]> {
    return (await companyRequestsRepository.listByCompany(userId)).map(toVerificationDocumentDto);
  },

  async uploadDocument(
    userId: string,
    documentType: string,
    file?: Express.Multer.File
  ): Promise<VerificationDocumentDto> {
    if (!file) {
      throw new AppError('Document file is required', 400, 'VALIDATION_ERROR');
    }

    const { mimeType, extension } = detectDocumentType(file.buffer);
    const company = await companiesRepository.findByUserId(userId);

    if (!company) {
      throw companyNotFoundError();
    }

    const pending = (await companyRequestsRepository.listByCompany(userId)).filter((d) => d.status === 'pending');
    if (pending.length >= MAX_PENDING_DOCUMENTS) {
      throw new AppError('Too many documents are already waiting for review', 409, 'TOO_MANY_DOCUMENTS');
    }

    const objectPath = `${userId}/${randomUUID()}.${extension}`;

    try {
      await documentStorage.upload(objectPath, file.buffer, mimeType);
    } catch (error) {
      logger.error('Failed to store verification document', error, { userId });
      throw new AppError('Failed to store document', 500, 'STORAGE_UPLOAD_FAILED');
    }

    let document;
    try {
      document = await companyRequestsRepository.create({
        companyId: userId,
        documentType,
        storagePath: objectPath,
        fileName: file.originalname.slice(0, 200)
      });
    } catch (error) {
      await documentStorage.deleteObjects([objectPath]).catch(() => undefined);
      throw error;
    }

    // New evidence after a rejection puts the company back in the review queue.
    if (company.verification_status === 'rejected') {
      await companiesRepository.setVerificationStatus(userId, 'pending');
      await authUserCache.delete(userId);
    }

    return toVerificationDocumentDto(document);
  },

  async getPublicById(id: string): Promise<CompanyPublicCardDto> {
    const company = await companiesRepository.findById(id);

    // Pending/rejected companies return the same 404 as unknown ids so their
    // existence is never leaked to students.
    if (!isCompanyVisible(company)) {
      throw companyNotFoundError();
    }

    return toCompanyPublicCardDto(company);
  }
};
