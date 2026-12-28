import type { UserProfile } from '@quizom/shared';

declare global {
  namespace Express {
    interface Request {
      requestId: string;
      user?: UserProfile;
    }
  }
}

export {};
