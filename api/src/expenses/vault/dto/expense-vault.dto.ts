import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  Equals,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsString,
  IsUUID,
  IsOptional,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  ARGON2ID_MAX_ITERATIONS,
  ARGON2ID_MAX_MEMORY_KIB,
  ARGON2ID_MIN_ITERATIONS,
  ARGON2ID_MIN_MEMORY_KIB,
  VAULT_ALGORITHM,
  VAULT_ENCRYPTION_VERSIONS,
  VAULT_KEY_KINDS,
  VAULT_MAX_BATCH,
  VAULT_MAX_CIPHERTEXT_BASE64,
  VAULT_MAX_RECORDS,
  VAULT_PLAINTEXT_BODY_BYTES,
  VAULT_RECORD_TYPES,
} from '../expense-vault.constants';

const BASE64 =
  /^(?:[A-Za-z0-9+/]{4})+(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
const MAX_INT = 2_147_483_647;
const AMOUNT = /^(?:|(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?)$/;

export class VaultWrappedKeyDto {
  @IsInt()
  @Min(1)
  @Max(MAX_INT)
  keyVersion!: number;

  @IsIn(VAULT_KEY_KINDS)
  kind!: (typeof VAULT_KEY_KINDS)[number];

  @IsIn(VAULT_ENCRYPTION_VERSIONS)
  encryptionVersion!: number;

  @Equals(VAULT_ALGORITHM)
  algorithm!: string;

  // Recovery keys and passkeys already have 256 random bits; only a passphrase needs a slow KDF.
  @IsIn(['ARGON2ID', 'HKDF-SHA256'])
  kdf!: 'ARGON2ID' | 'HKDF-SHA256';

  @IsString()
  @Matches(/^[A-Za-z0-9+/]{22}==$/)
  kdfSalt!: string;

  @ValidateIf((key: VaultWrappedKeyDto) => key.kdf === 'ARGON2ID')
  @IsInt()
  @Min(ARGON2ID_MIN_MEMORY_KIB)
  @Max(ARGON2ID_MAX_MEMORY_KIB)
  kdfMemoryKib?: number;

  @ValidateIf((key: VaultWrappedKeyDto) => key.kdf === 'ARGON2ID')
  @IsInt()
  @Min(ARGON2ID_MIN_ITERATIONS)
  @Max(ARGON2ID_MAX_ITERATIONS)
  kdfIterations?: number;

  @ValidateIf((key: VaultWrappedKeyDto) => key.kdf === 'ARGON2ID')
  @IsInt()
  @Min(1)
  @Max(4)
  kdfParallelism?: number;

  @IsString()
  @Matches(/^[A-Za-z0-9+/]{16}$/)
  nonce!: string;

  @IsString()
  @Matches(/^[A-Za-z0-9+/]{64}$/)
  wrappedKey!: string;

  @ValidateIf((key: VaultWrappedKeyDto) => key.kind === 'PASSKEY')
  @IsString()
  @MinLength(24)
  @MaxLength(1364)
  @Matches(BASE64)
  credentialId?: string;
}

/** Every write names the vault it was made for, which may have been erased and recreated since. */
class VaultTargetDto {
  @IsUUID()
  vaultId!: string;
}

export class CreateVaultDto extends VaultTargetDto {
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(2)
  @ValidateNested({ each: true })
  @Type(() => VaultWrappedKeyDto)
  keys!: VaultWrappedKeyDto[];
}

export class ReplaceVaultKeysDto extends VaultTargetDto {
  @IsInt()
  @Min(1)
  @Max(MAX_INT)
  expectedRevision!: number;

  @IsInt()
  @Min(1)
  @Max(MAX_INT)
  keyVersion!: number;

  // Two or three wraps per live version; at most two versions are live, during a rotation.
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(6)
  @ValidateNested({ each: true })
  @Type(() => VaultWrappedKeyDto)
  keys!: VaultWrappedKeyDto[];
}

export class RetireVaultKeyDto extends VaultTargetDto {
  @IsInt()
  @Min(1)
  @Max(MAX_INT)
  expectedRevision!: number;
}

export class VaultRecordUpsertDto {
  @IsUUID()
  id!: string;

  @IsIn(VAULT_RECORD_TYPES)
  recordType!: (typeof VAULT_RECORD_TYPES)[number];

  @IsInt()
  @Min(1)
  @Max(MAX_INT)
  revision!: number;

  @IsIn(VAULT_ENCRYPTION_VERSIONS)
  encryptionVersion!: number;

  @IsInt()
  @Min(1)
  @Max(MAX_INT)
  keyVersion!: number;

  @Equals(VAULT_ALGORITHM)
  algorithm!: string;

  @IsString()
  @Matches(/^[A-Za-z0-9+/]{16}$/)
  nonce!: string;

  @IsString()
  @MaxLength(VAULT_MAX_CIPHERTEXT_BASE64)
  @Matches(BASE64)
  ciphertext!: string;
}

export class VaultRecordDeletionDto {
  @IsUUID()
  id!: string;

  @IsInt()
  @Min(2)
  @Max(MAX_INT)
  revision!: number;
}

export class SaveVaultRecordsDto extends VaultTargetDto {
  // A device still replaying a migration must not touch records once another device finished it.
  @IsBoolean()
  migrating!: boolean;

  @IsArray()
  @ArrayMaxSize(VAULT_MAX_BATCH)
  @ValidateNested({ each: true })
  @Type(() => VaultRecordUpsertDto)
  upserts!: VaultRecordUpsertDto[];

  @IsArray()
  @ArrayMaxSize(VAULT_MAX_BATCH)
  @ValidateNested({ each: true })
  @Type(() => VaultRecordDeletionDto)
  deletes!: VaultRecordDeletionDto[];
}

export class CommitVaultMigrationDto extends VaultTargetDto {
  @IsString()
  @Matches(/^[0-9a-f]{64}$/)
  legacyDigest!: string;
}

export class EraseVaultDto extends VaultTargetDto {
  // Cancelling keeps legacy plaintext; erasing destroys ciphertext nobody can restore.
  @IsIn(['CANCEL_MIGRATION', 'ERASE_ENCRYPTED_DATA'])
  action!: 'CANCEL_MIGRATION' | 'ERASE_ENCRYPTED_DATA';
}

export class VaultPlaintextEntryDto {
  @IsUUID()
  id!: string;

  @IsIn(['expense', 'income'])
  type!: 'expense' | 'income';

  @IsString()
  @Matches(/^(?:|\d{4}-\d{2}-\d{2})$/)
  date!: string;

  @IsString()
  @MaxLength(120)
  category!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  customCategory?: string;

  @IsString()
  @MaxLength(500)
  note!: string;

  @IsBoolean()
  showNote!: boolean;

  @IsString()
  @MaxLength(64)
  @Matches(AMOUNT)
  amount!: string;
}

export class VaultPlaintextProfileDto {
  @IsIn(['USD', 'KHR'])
  currency!: 'USD' | 'KHR';

  @IsIn(['all', 'month', 'week', 'today'])
  rangeMode!: 'all' | 'month' | 'week' | 'today';

  @IsIn(['monthly', 'weekly'])
  budgetPeriod!: 'monthly' | 'weekly';

  @IsString()
  @MaxLength(64)
  @Matches(AMOUNT)
  budgetAmount!: string;

  @IsString()
  @MaxLength(VAULT_PLAINTEXT_BODY_BYTES)
  raw!: string;
}

/** Everything the owner's browser decrypted, handed back so the account stops being encrypted. */
export class RestorePlaintextDto extends VaultTargetDto {
  // The last change the browser decrypted. A later one means its copy is no longer complete.
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  lastSeq!: number;

  @ValidateNested()
  @Type(() => VaultPlaintextProfileDto)
  profile!: VaultPlaintextProfileDto;

  // In list order: an entry's place here becomes its position.
  @IsArray()
  @ArrayMaxSize(VAULT_MAX_RECORDS)
  @ValidateNested({ each: true })
  @Type(() => VaultPlaintextEntryDto)
  entries!: VaultPlaintextEntryDto[];
}
