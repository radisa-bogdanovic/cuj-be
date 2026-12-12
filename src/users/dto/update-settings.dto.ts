import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsNumber, IsOptional, Max, Min } from 'class-validator';

export class UpdateSettingsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0.5)
  @Max(3)
  rate?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(5)
  @Max(120)
  skipSeconds?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  autoplayNext?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  resumeOnOpen?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  volume?: number;

  @ApiPropertyOptional({ enum: ['blue', 'wine', 'forest', 'amber'] })
  @IsOptional()
  @IsIn(['blue', 'wine', 'forest', 'amber'])
  theme?: string;
}
