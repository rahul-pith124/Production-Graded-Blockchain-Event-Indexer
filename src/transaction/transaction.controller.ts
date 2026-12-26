import { Controller, Get, Param, Query } from '@nestjs/common';
import { SerializedTransaction } from '../block/block.helper';
import { PaginatedResponse } from '../common/common.types';
import { ChainIdQueryDto } from '../common/dto/pagination-query.dto';
import { GetTransactionsDto } from './dto/get-transactions.dto';
import { TransactionHashParamDto } from './dto/transaction-hash-param.dto';
import {
    TransactionDetailResponse,
    TransactionService,
} from './transaction.service';

@Controller('transactions')
export class TransactionController {
    constructor(private readonly transactionService: TransactionService) {}

    @Get()
    async findAll(
        @Query() query: GetTransactionsDto,
    ): Promise<PaginatedResponse<SerializedTransaction>> {
        return this.transactionService.findAll(query);
    }

    @Get(':hash')
    async findByHash(
        @Param() params: TransactionHashParamDto,
        @Query() query: ChainIdQueryDto,
    ): Promise<TransactionDetailResponse> {
        return this.transactionService.findByHash(params.hash, query.chainId);
    }
}
