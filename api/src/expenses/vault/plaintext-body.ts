import type { INestApplication } from '@nestjs/common';
import { json, type NextFunction, type Request, type Response } from 'express';
import { VAULT_PLAINTEXT_BODY_BYTES } from './expense-vault.constants';

/**
 * Only the request that turns encryption off may be larger than the default 100 KB. Call this
 * before the application starts, so it runs ahead of the default parser.
 */
export function acceptVaultPlaintextBody(app: INestApplication) {
  const parse = json({ limit: VAULT_PLAINTEXT_BODY_BYTES });
  // Wrapped, because Nest leaves out its own JSON parser for every other route when it finds
  // Express's parser already registered under its own name.
  app.use(
    '/expenses/vault/plaintext',
    (request: Request, response: Response, next: NextFunction) =>
      parse(request, response, next),
  );
}
