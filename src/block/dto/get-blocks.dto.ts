import { Transform } from 'class-transformer';
import {
    IsInt,
    IsOptional,
    IsString,
    Matches,
    Max,
    Min,
} from 'class-validator';

export class GetBlocksDto {
    @IsOptional()
    @Transform(({ value }: { value: string }) => parseInt(value, 10))
    @IsInt()
    @Min(0)
    offset: number = 0;

    @IsOptional()
    @Transform(({ value }: { value: string }) => parseInt(value, 10))
    @IsInt()
    @Min(1)
    @Max(100)
    limit: number = 10;

    @IsOptional()
    @IsString()
    @Matches(/^[1-9][0-9]*$/, {
        message: 'chainId must be a positive integer string',
    })
    chainId: string;
}
