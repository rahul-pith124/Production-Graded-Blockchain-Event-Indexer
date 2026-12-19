import { Transform } from 'class-transformer';
import {
    IsInt,
    IsOptional,
    IsString,
    Matches,
    Max,
    Min,
} from 'class-validator';

export class ChainIdQueryDto {
    @IsOptional()
    @IsString()
    @Matches(/^[1-9][0-9]*$/, {
        message: 'chainId must be a positive integer string',
    })
    chainId?: string;
}

export class PaginationQueryDto extends ChainIdQueryDto {
    @IsOptional()
    @Transform(({ value }: { value: unknown }) =>
        typeof value === 'string' ? parseInt(value, 10) : value,
    )
    @IsInt()
    @Min(0)
    offset: number = 0;

    @IsOptional()
    @Transform(({ value }: { value: unknown }) =>
        typeof value === 'string' ? parseInt(value, 10) : value,
    )
    @IsInt()
    @Min(1)
    @Max(100)
    limit: number = 10;
}
