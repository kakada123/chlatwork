import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

import { capabilities, VoiceActor, Line } from './studio-contract';
export { capabilities };
export class AnalysisRequest {
  @IsIn(['single', 'multi']) mode: 'single' | 'multi';
  @IsString() @Matches(/\S/) @MaxLength(12000) original: string;
}
export class Actor implements VoiceActor {
  @Matches(/^[a-zA-Z0-9_-]{1,50}$/) id: string;
  @Matches(/\S/) @MaxLength(80) name: string;
  @IsIn(['male', 'female', 'any']) gender: 'male' | 'female' | 'any';
  @IsIn(capabilities.ages) ageGroup: string;
  @IsIn(['gemini']) provider: 'gemini';
  @IsIn([...capabilities.voices.male, ...capabilities.voices.female]) voiceId: string;
  @IsIn(capabilities.languages) language: 'km' | 'en';
  @IsString() @MaxLength(60) accent = '';
  @IsString() @MaxLength(60) texture = '';
  @IsString() @MaxLength(40) tone = '';
  @IsNumber() @Min(0.7) @Max(1.4) speed = 1;
  @IsNumber() @Min(-3) @Max(3) pitch = 0;
  @IsIn(capabilities.emotions) defaultEmotion = 'natural';
  @IsIn(capabilities.styles) speakingStyle = 'casual conversation';
  @IsString() @MaxLength(500) instructions = '';
}
export const voiceMatchesGender = (a: Actor) =>
  a.gender === 'any' || capabilities.voices[a.gender].includes(a.voiceId);
export class DialogueSegment implements Line {
  @Matches(/^[a-zA-Z0-9_-]{1,50}$/) id: string;
  @Matches(/^[a-zA-Z0-9_-]{1,50}$/) actorId: string;
  @Matches(/\S/) @MaxLength(100) sceneId: string;
  @Matches(/\S/) @MaxLength(12000) spokenText: string;
  @IsIn(['', ...capabilities.emotions]) emotion = '';
  @IsString() @MaxLength(300) actingInstructions = '';
  @IsInt() @Min(0) @Max(10000) pauseBeforeMs = 0;
  @IsInt() @Min(0) @Max(10000) pauseAfterMs = 0;
  @IsInt() @Min(0) @Max(600000) trimStartMs = 0;
  @IsInt() @Min(0) @Max(600000) trimEndMs = 0;
  @IsBoolean() confirmed: boolean;
  @Matches(/^[\w-]{0,40}$/) take = '';
}
export class Pronunciation {
  @Matches(/\S/, { message: 'Enter the original word or remove the pronunciation row.' })
  @MaxLength(80)
  word: string;
  @Matches(/\S/, { message: 'Enter a pronunciation or remove the row.' })
  @MaxLength(100)
  reading: string;
}
export class StudioRequest {
  @IsIn(['single', 'multi']) mode: 'single' | 'multi';
  @IsArray()
  @ArrayUnique((v: Actor) => v?.id)
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => Actor)
  actors: Actor[];
  @IsArray()
  @ArrayUnique((v: DialogueSegment) => v?.id)
  @ArrayMinSize(1)
  @ArrayMaxSize(120)
  @ValidateNested({ each: true })
  @Type(() => DialogueSegment)
  segments: DialogueSegment[];
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  // Older saved projects may include untouched editor rows. Still validate partial entries.
  @Transform(
    ({ value }) =>
      Array.isArray(value)
        ? value.filter(
            (row) =>
              !(
                row instanceof Pronunciation &&
                typeof row.word === 'string' &&
                typeof row.reading === 'string' &&
                !row.word.trim() &&
                !row.reading.trim()
              ),
          )
        : value,
    { toClassOnly: true },
  )
  @Type(() => Pronunciation)
  dictionary: Pronunciation[] = [];
  @IsBoolean() verify = false;
  @IsBoolean() compress = false;
  @IsBoolean() trim = false;
}
