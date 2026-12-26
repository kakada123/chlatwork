import { IsIn, IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class SsoAuthorizeDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  clientId!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(512)
  redirectUri!: string;

  /** BASE64URL(SHA-256(code_verifier)): always 43 characters. */
  @Matches(/^[A-Za-z0-9_-]{43}$/)
  codeChallenge!: string;

  // The plain method would let anyone who sees the authorization request redeem the code.
  @IsIn(['S256'])
  codeChallengeMethod!: 'S256';

  @IsOptional()
  @IsString()
  @MaxLength(255)
  nonce?: string;
}
