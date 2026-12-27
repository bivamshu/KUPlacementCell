import { AuthenticatedUser } from '../modules/auth';

declare global {
  namespace Express {
    interface Request {
      id?: string;
      user?: AuthenticatedUser;
    }
  }
}

export {};
