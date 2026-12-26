import { Injectable } from '@nestjs/common';
import { SerializedEventLog, serializeEventLog } from '../block/block.helper';
import { PaginatedResponse } from '../common/common.types';
import { PrismaService } from '../database/prisma.service';
import { Prisma } from '../generated/prisma/client';
import { GetLogsDto } from './dto/get-logs.dto';

@Injectable()
export class EventLogService {
    constructor(private readonly prisma: PrismaService) {}

    async findAll(
        query: GetLogsDto,
    ): Promise<PaginatedResponse<SerializedEventLog>> {
        const where: Prisma.EventLogWhereInput = {
            block: { isCanonical: true },
            ...(query.chainId ? { chainId: BigInt(query.chainId) } : {}),
            ...(query.address
                ? { address: { equals: query.address, mode: 'insensitive' } }
                : {}),
            ...(query.topic0
                ? { topic0: { equals: query.topic0, mode: 'insensitive' } }
                : {}),
            ...(query.blockNumber
                ? { blockNumber: BigInt(query.blockNumber) }
                : {}),
            ...(query.transactionHash
                ? {
                      transactionHash: {
                          equals: query.transactionHash,
                          mode: 'insensitive',
                      },
                  }
                : {}),
        };

        const [logs, total] = await Promise.all([
            this.prisma.eventLog.findMany({
                where,
                orderBy: [{ blockNumber: 'desc' }, { logIndex: 'asc' }],
                skip: query.offset,
                take: query.limit,
            }),
            this.prisma.eventLog.count({ where }),
        ]);

        return {
            data: logs.map((log) => serializeEventLog(log)),
            pagination: {
                offset: query.offset,
                limit: query.limit,
                total,
            },
        };
    }
}
