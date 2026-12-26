import type { UserRole } from '@prisma/client';

export interface AccessTokenPayload {
  sub: string;
  role: UserRole;
  type: 'access';
  /** Sign-in session. Absent only on tokens issued before sessions existed. */
  sid?: string;
}

export interface GoogleLinkTicketPayload {
  sub: string;
  type: 'google-link';
}

export interface CurrentUser {
  id: string;
  role: UserRole;
  /** Absent when the request carries a token issued before sessions existed. */
  sessionId?: string;
}
