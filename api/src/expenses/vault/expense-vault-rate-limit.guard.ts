import {
  Injectable,
  SetMetadata,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  InjectThrottlerStorage,
  ThrottlerException,
  type ThrottlerStorage,
} from '@nestjs/throttler';
import { createHash } from 'node:crypto';

const KEY_CHANGE = 'expense-vault:key-change';
/** Creating, rewrapping, or erasing a vault is rare; cap it far below record synchronization. */
export const VaultKeyChange = () => SetMetadata(KEY_CHANGE, true);

@Injectable()
export class ExpenseVaultRateLimitGuard implements CanActivate {
  constructor(
    @InjectThrottlerStorage() private readonly storage: ThrottlerStorage,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const userId = context
      .switchToHttp()
      .getRequest<{ user?: { id?: string } }>().user?.id;
    if (!userId) throw new UnauthorizedException();
    const keyChange = this.reflector.get<boolean>(
      KEY_CHANGE,
      context.getHandler(),
    );
    const name = keyChange ? 'expense-vault-keys' : 'expense-vault';
    const [ttl, limit] = keyChange ? [600_000, 20] : [60_000, 300];
    // Nuxt forwards many accounts through one IP, so limit by account after JWT authentication.
    const key = `${name}:${createHash('sha256').update(userId).digest('hex')}`;
    const result = await this.storage.increment(key, ttl, limit, ttl, name);
    if (result.isBlocked) throw new ThrottlerException();
    return true;
  }
}
