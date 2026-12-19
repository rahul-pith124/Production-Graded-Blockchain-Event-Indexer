import { IsNotEmpty, IsString, Matches } from 'class-validator';

export class BlockNumberParamDto {
    @IsString()
    @IsNotEmpty()
    @Matches(/^[0-9]+$/, {
        message: 'blockNumber must be a non-negative integer string',
    })
    blockNumber: string;
}
