import { Controller, Get, Query } from '@nestjs/common';
import { SerializedEventLog } from '../block/block.helper';
import { PaginatedResponse } from '../common/common.types';
import { GetLogsDto } from './dto/get-logs.dto';
import { EventLogService } from './event-log.service';

@Controller('logs')
export class EventLogController {
    constructor(private readonly eventLogService: EventLogService) {}

    @Get()
    async findAll(
        @Query() query: GetLogsDto,
    ): Promise<PaginatedResponse<SerializedEventLog>> {
        return this.eventLogService.findAll(query);
    }
}
