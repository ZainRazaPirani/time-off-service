import { Controller, Post, Body, HttpException, HttpStatus, Param, Get, HttpCode } from '@nestjs/common';
import { RequestsService } from './requests.service';

@Controller('api/v1')
export class RequestsController {
    constructor(private readonly requestsService: RequestsService) {}

    @Post('requests')
    @HttpCode(202)
    async createRequest(@Body() payload: any) {
      return this.requestsService.createRequest(payload);
    }

    @HttpCode(HttpStatus.OK)
    @Post('requests/:requestId/approve')
    async approveRequest(
      @Param('requestId') requestId: string,
      @Body() payload: any,
    ) {
      return this.requestsService.approveRequest(requestId, payload);
    }

    @Get('requests/:requestId')
    async getRequest(@Param('requestId') requestId: string) {
      // Note: GetParam doesn't exist; using explicit param decorator
      return this.requestsService.getRequestById(requestId);
    }

    @HttpCode(HttpStatus.OK)
    @Post('requests/:requestId/confirm-hcm')
    async confirmHcm(
      @Param('requestId') requestId: string,
      @Body() payload: any,
    ) {
      return this.requestsService.confirmHcm(requestId, payload);
    }

    @Get('requests/:requestId/audit')
    async getAuditLog(@Param('requestId') requestId: string) {
      return this.requestsService.getAuditLogs(requestId);
    }
}
