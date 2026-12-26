import { IsOptional, IsString, Matches } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

export class GetLogsDto extends PaginationQueryDto {
    @IsOptional()
    @IsString()
    @Matches(/^0x[a-fA-F0-9]{40}$/, {
        message: 'address must be a valid 20-byte contract address',
    })
    address?: string;

    @IsOptional()
    @IsString()
    @Matches(/^0x[a-fA-F0-9]{64}$/, {
        message: 'topic0 must be a valid 32-byte topic hash',
    })
    topic0?: string;

    @IsOptional()
    @IsString()
    @Matches(/^[0-9]+$/, {
        message: 'blockNumber must be a non-negative integer string',
    })
    blockNumber?: string;

    @IsOptional()
    @IsString()
    @Matches(/^0x[a-fA-F0-9]{64}$/, {
        message: 'transactionHash must be a valid 32-byte transaction hash',
    })
    transactionHash?: string;
}
