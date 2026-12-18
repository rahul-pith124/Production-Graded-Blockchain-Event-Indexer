import { IsNotEmpty, IsString, Matches } from 'class-validator';

export class CreateBlockDto {
    @IsString()
    @IsNotEmpty()
    @Matches(/^[1-9][0-9]*$/, {
        message: 'chainId must be a positive integer string',
    })
    chainId: string;

    @IsString()
    @IsNotEmpty()
    @Matches(/^[0-9]+$/, {
        message: 'blockNumber must be a non-negative integer string',
    })
    blockNumber: string;

    @IsString()
    @IsNotEmpty()
    @Matches(/^0x[a-fA-F0-9]{64}$/, {
        message: 'blockHash must be a valid 32-byte hex hash',
    })
    blockHash: string;

    @IsString()
    @IsNotEmpty()
    @Matches(/^0x[a-fA-F0-9]{64}$/, {
        message: 'parentHash must be a valid 32-byte hex hash',
    })
    parentHash: string;

    @IsString()
    @IsNotEmpty()
    @Matches(/^[0-9]+$/, {
        message: 'blockTimestamp must be a non-negative integer string',
    })
    blockTimestamp: string;
}
