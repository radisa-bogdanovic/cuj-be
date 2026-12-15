import { ArrayMaxSize, ArrayMinSize, IsArray, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { CreateChapterDto } from './create-chapter.dto.js';

/**
 * Skupni upis epizoda za uvoz podkasta (podcast_import.py): jedan zahtev
 * umesto stotina pojedinačnih POST-ova. Server epizode upisuje u jednom
 * INSERT-u, preskače već postojeće po audio putanji i redne brojeve dodeljuje
 * iza najvećeg postojećeg u bazi — zato je upis bezbedan i kad se odgovor
 * izgubi pa se isti paket pošalje ponovo.
 */
export class BulkCreateChaptersDto {
  @ApiProperty({ type: [CreateChapterDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => CreateChapterDto)
  chapters: CreateChapterDto[];
}
