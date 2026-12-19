import { IsNotEmpty, IsString, Matches } from 'class-validator';

export class TransactionHashParamDto {
    @IsString()
    @IsNotEmpty()
    @Matches(/^0x[a-fA-F0-9]{64}$/, {
        message: 'hash must be a valid 32-byte transaction hash',
    })
    hash: string;
}
