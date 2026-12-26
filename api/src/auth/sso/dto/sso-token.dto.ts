import { IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';

// Field names follow the OAuth 2.0 token request, so any standard client library can call this.
export class SsoTokenDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  grant_type!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  code!: string;

  /** RFC 7636: 43 to 128 unreserved characters. */
  @Matches(/^[A-Za-z0-9._~-]{43,128}$/)
  code_verifier!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  client_id!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(512)
  redirect_uri!: string;
}
