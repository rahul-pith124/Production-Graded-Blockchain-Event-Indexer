import { IsOptional, IsString, Matches } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

export class GetTransactionsDto extends PaginationQueryDto {
    @IsOptional()
    @IsString()
    @Matches(/^0x[a-fA-F0-9]{40}$/, {
        message: 'from must be a valid 20-byte EVM address',
    })
    from?: string;

    @IsOptional()
    @IsString()
    @Matches(/^0x[a-fA-F0-9]{40}$/, {
        message: 'to must be a valid 20-byte EVM address',
    })
    to?: string;

    @IsOptional()
    @IsString()
    @Matches(/^0x[a-fA-F0-9]{40}$/, {
        message: 'address must be a valid 20-byte EVM address',
    })
    address?: string;

    @IsOptional()
    @IsString()
    @Matches(/^[0-9]+$/, {
        message: 'blockNumber must be a non-negative integer string',
    })
    blockNumber?: string;
}
