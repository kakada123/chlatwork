import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  audioKinds,
  audioLimits,
  generationModes,
  type AudioKind,
  type AudioRequest,
  type GenerationMode,
} from './audio-contract';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class SoundRequest implements AudioRequest {
  @IsIn(audioKinds) kind!: AudioKind;
  @Transform(trim) @IsString() @MinLength(3) @MaxLength(audioLimits.prompt) prompt!: string;
  @IsNumber() @Min(0.5) @Max(600) seconds!: number;
  @IsBoolean() loop!: boolean;
  @IsIn(generationModes) mode!: GenerationMode;
  @IsOptional() @Matches(/^[a-z0-9-]{1,32}$/) provider?: string;
  @IsOptional() @IsInt() @Min(0) @Max(99) variation?: number;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(audioLimits.name) name?: string;
}
export class SoundBatch {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(audioLimits.batch) @ValidateNested({ each: true }) @Type(() => SoundRequest)
  requests!: SoundRequest[];
  @IsOptional() @IsInt() @Min(0) @Max(9) priority?: number;
}
export class JobQuery {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.split(',').filter(Boolean) : value))
  @IsArray() @ArrayMaxSize(100) @IsUUID('4', { each: true })
  ids?: string[];
}
export class AssetQuery {
  @IsOptional() @IsIn(audioKinds) kind?: AudioKind;
  @IsOptional() @IsString() @MaxLength(audioLimits.search) search?: string;
  @IsOptional() @Transform(({ value }) => value === 'true' || value === true) @IsBoolean() favorite?: boolean;
  @IsOptional() @IsString() @MaxLength(audioLimits.collection) collection?: string;
}
export class AssetPatch {
  @IsOptional() @Transform(trim) @IsString() @MinLength(1) @MaxLength(audioLimits.name) name?: string;
  @IsOptional() @IsBoolean() favorite?: boolean;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(audioLimits.collection) collection?: string;
}

class PlanLine {
  @Matches(/^[a-zA-Z0-9_-]{1,50}$/) id!: string;
  @IsString() @MaxLength(80) speaker!: string;
  @IsString() @MaxLength(12000) text!: string;
}
class PlanSceneBody {
  @Matches(/^[a-zA-Z0-9_-]{1,50}$/) id!: string;
  @IsString() @MaxLength(120) title!: string;
  @IsArray() @ArrayMaxSize(400) @ValidateNested({ each: true }) @Type(() => PlanLine) lines!: PlanLine[];
}
export class PlanRequest {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(audioLimits.planScenes) @ValidateNested({ each: true }) @Type(() => PlanSceneBody)
  scenes!: PlanSceneBody[];
  @IsIn(generationModes) mode!: GenerationMode;
}
