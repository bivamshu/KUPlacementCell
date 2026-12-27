import { Router, type RequestHandler } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { authorize } from '../../middleware/authorize';
import {
  authIpRateLimiter,
  authRateLimiter,
  sensitiveActionRateLimiter
} from '../../middleware/rateLimiter';
import { validate } from '../../middleware/validate';
import { successResponse } from '../../utils/apiResponse';
import { accountService } from './account.service';
import { authController } from './auth.controller';
import { Role } from './auth.constants';
import {
  adminLoginSchema,
  changePasswordSchema,
  companyVerificationDocumentSchema,
  deleteAccountSchema,
  emailOnlySchema,
  loginSchema,
  logoutSchema,
  refreshTokensSchema,
  registerCompanySchema,
  registerStudentSchema,
  resetPasswordSchema,
  verifyOtpSchema
} from './auth.validation';

const router = Router();

/** For endpoints that accept credentials, codes or email addresses from anonymous callers. */
const guarded: RequestHandler[] = [authIpRateLimiter, authRateLimiter];

router.post('/register/student', ...guarded, validate(registerStudentSchema), authController.registerStudent);
router.post('/register/company', ...guarded, validate(registerCompanySchema), authController.registerCompany);
router.post('/verify-otp', ...guarded, validate(verifyOtpSchema), authController.verifyOtp);
router.post('/login', ...guarded, validate(loginSchema), authController.login);
router.post('/admin/login', ...guarded, validate(adminLoginSchema), authController.adminLogin);
router.post('/resend-otp', ...guarded, validate(emailOnlySchema), async (req, res) => {
  res.json(successResponse(await accountService.resendStudentOtp(req.body), 'If the account needs verifying, a code was sent'));
});
router.post('/forgot-password', ...guarded, validate(emailOnlySchema), async (req, res) => {
  res.json(successResponse(await accountService.forgotPassword(req.body), 'If the account exists, an email was sent'));
});
router.post('/reset-password', authIpRateLimiter, validate(resetPasswordSchema), async (req, res) => {
  res.json(successResponse(await accountService.resetPassword(req.body), 'Password reset'));
});
// Not behind the strict limiter: browsers call this in the background.
router.post('/refresh', validate(refreshTokensSchema), authController.refreshTokens);

router.get('/me', authenticate, authController.me);
router.post('/logout', authenticate, validate(logoutSchema), authController.logout);
router.post('/logout-all', authenticate, authController.logoutAll);

router.post(
  '/change-password',
  authenticate,
  sensitiveActionRateLimiter,
  validate(changePasswordSchema),
  async (req, res) => {
    res.json(successResponse(await accountService.changePassword(req.user!, req.body, req.ip), 'Password changed'));
  }
);

router.delete('/me', authenticate, sensitiveActionRateLimiter, validate(deleteAccountSchema), async (req, res) => {
  res.json(successResponse(await accountService.deleteAccount(req.user!, req.body, req.ip), 'Account deleted'));
});

router.post(
  '/company/verification-documents',
  authenticate,
  authorize(Role.COMPANY),
  validate(companyVerificationDocumentSchema),
  authController.createCompanyVerificationDocument
);

export default router;
