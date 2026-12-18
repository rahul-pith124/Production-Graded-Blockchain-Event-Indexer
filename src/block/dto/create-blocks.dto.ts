import { Type } from 'class-transformer';
import {
    ArrayMaxSize,
    ArrayMinSize,
    IsArray,
    ValidateNested,
} from 'class-validator';
import { CreateBlockDto } from './create-block.dto';

export class CreateBlocksDto {
    @IsArray()
    @ArrayMinSize(1)
    @ArrayMaxSize(1000)
    @ValidateNested({ each: true })
    @Type(() => CreateBlockDto)
    blocks: CreateBlockDto[];
}
