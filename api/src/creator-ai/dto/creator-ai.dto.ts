import { Type } from 'class-transformer';
import { AiFeature } from '@prisma/client';
import {
  ArrayMaxSize,
  IsArray,
  IsDefined,
  IsObject,
  ValidateIf,
  ValidateNested,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Matches,
  Min,
  MinLength,
} from 'class-validator';

import {
  STUDIO_CATEGORIES,
  STUDIO_FORMATS,
  type StudioFormat,
} from '../studio-prompt';

export const CREATOR_PLATFORMS = [
  'FACEBOOK',
  'TIKTOK',
  'INSTAGRAM',
  'YOUTUBE',
] as const;
export const CREATOR_LANGUAGES = ['KHMER', 'ENGLISH', 'KHMER_ENGLISH'] as const;
export const CREATOR_TONES = [
  'NATURAL',
  'FRIENDLY',
  'PROFESSIONAL',
  'FUNNY',
  'GEN_Z',
  'SELLING',
  'CASUAL',
  'SHORTER',
  'MORE_ENGAGING',
  'NATURAL_KHMER',
  'SELLER',
] as const;

export type CreatorPlatform = (typeof CREATOR_PLATFORMS)[number];
export type CreatorLanguage = (typeof CREATOR_LANGUAGES)[number];
export type CreatorTone = (typeof CREATOR_TONES)[number];

class LanguageToneDto {
  @IsIn(CREATOR_LANGUAGES)
  language!: CreatorLanguage;

  @IsIn(CREATOR_TONES)
  tone!: CreatorTone;
}

class PostFields extends LanguageToneDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2_000)
  topic!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  instructions?: string;
}

class RelatedNewsDto {
  @IsInt() @Min(1) id!: number;
  @IsString() @MaxLength(300) title!: string;
  @IsString() @MaxLength(250) content!: string;
}

class StudioOptionsDto {
  @IsIn(STUDIO_FORMATS) format!: StudioFormat;
  @IsIn(['SHORT', 'MEDIUM', 'LONG']) length!: 'SHORT' | 'MEDIUM' | 'LONG';
  @IsIn(STUDIO_CATEGORIES) category!: string;
}

class NewsContextDto {
  @IsString() @MaxLength(70) publisher!: string;
  @IsString() @MaxLength(5000) summary!: string;
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => RelatedNewsDto)
  related!: RelatedNewsDto[];

  // Absent on desktop versions that only request the original news summary.
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => StudioOptionsDto)
  studio?: StudioOptionsDto;
}

export class GeneratePostDto extends PostFields {
  @IsIn([...CREATOR_PLATFORMS, 'TELEGRAM'])
  platform!: CreatorPlatform | 'TELEGRAM';

  @ValidateIf((o) => o.platform === 'TELEGRAM' || o.news !== undefined)
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => NewsContextDto)
  declare news?: NewsContextDto;
}

export class GenerateScriptDto extends PostFields {
  @IsIn(CREATOR_PLATFORMS)
  platform!: CreatorPlatform;

  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(600)
  durationSeconds!: number;
}

export class GenerateHooksDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2_000)
  topic!: string;

  @IsIn(CREATOR_PLATFORMS)
  platform!: CreatorPlatform;

  @IsIn(CREATOR_TONES)
  tone!: CreatorTone;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  count = 5;
}

export class GenerateIdeasDto {
  @IsString()
  @MinLength(1)
  @MaxLength(1_000)
  niche!: string;

  @IsIn(CREATOR_PLATFORMS)
  platform!: CreatorPlatform;

  @IsIn([
    'GROW_AUDIENCE',
    'SELL_PRODUCT',
    'EDUCATE',
    'ENGAGEMENT',
    'BRAND_AWARENESS',
  ])
  goal!:
    | 'GROW_AUDIENCE'
    | 'SELL_PRODUCT'
    | 'EDUCATE'
    | 'ENGAGEMENT'
    | 'BRAND_AWARENESS';

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  count = 5;
}

export class KhmerGrammarDto {
  @IsString()
  @MinLength(1)
  @MaxLength(8_000)
  content!: string;
}

export class CorrectGrammarDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(8_000)
  @Matches(/\S/u, { message: 'text must contain non-whitespace text' })
  text?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(8_000)
  @Matches(/\S/u, { message: 'content must contain non-whitespace text' })
  content?: string;

  @IsOptional()
  @IsIn(['grammar', 'polish'])
  mode?: 'grammar' | 'polish' = 'grammar';

  @IsOptional()
  @IsString()
  @MaxLength(10)
  language?: string = 'en';
}

export class RewriteDto extends LanguageToneDto {
  @IsString()
  @MinLength(1)
  @MaxLength(8_000)
  content!: string;
}

export class LatinToKhmerDto {
  @IsString()
  @MinLength(1)
  @MaxLength(4_000)
  content!: string;
}

export class TextConversionDto {
  @IsString()
  @MinLength(1)
  @MaxLength(4_000)
  @Matches(/\S/u, { message: 'content must contain non-whitespace text' })
  content!: string;
}

export class FacebookToTikTokDto extends RewriteDto {}

export class LongToShortDto {
  @IsString()
  @MinLength(1)
  @MaxLength(12_000)
  content!: string;

  @IsIn(['SHORT', 'VERY_SHORT', 'TIKTOK', 'FACEBOOK_SHORT'])
  style!: 'SHORT' | 'VERY_SHORT' | 'TIKTOK' | 'FACEBOOK_SHORT';

  @IsIn(CREATOR_LANGUAGES)
  language!: CreatorLanguage;
}

export class VideoGenerateDto extends LanguageToneDto {
  @IsOptional()
  @IsIn(['SHORT_PHRASES', 'ORIGINAL_SEGMENTS'])
  subtitleStyle?: 'SHORT_PHRASES' | 'ORIGINAL_SEGMENTS';
}

export class CreatorVideoUploadTicketDto {
  @IsEnum(AiFeature)
  feature!: AiFeature;
}
