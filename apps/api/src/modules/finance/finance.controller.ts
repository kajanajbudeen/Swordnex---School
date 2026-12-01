import { Controller, Get, Post, Patch, Body, Param, Headers, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { FinanceService } from './finance.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { TenantGuard } from '../../common/guards/tenant.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole } from '@prisma/client';

@ApiTags('Finance, Payment Gateways & General Ledger')
@Controller('finance')
export class FinanceController {
  constructor(private readonly financeService: FinanceService) {}

  @Post('webhooks/razorpay')
  @ApiOperation({ summary: 'Verified Razorpay signed webhook endpoint (idempotent)' })
  razorpayWebhook(
    @Headers('x-razorpay-signature') sig: string,
    @Req() req: any,
    @Body() payload: any,
  ) {
    const rawBody = req.rawBody ? req.rawBody.toString('utf8') : JSON.stringify(payload);
    return this.financeService.processWebhook('RAZORPAY', rawBody, sig, payload);
  }

  @Post('webhooks/cashfree')
  @ApiOperation({ summary: 'Verified Cashfree signed webhook endpoint (idempotent)' })
  cashfreeWebhook(
    @Headers('x-webhook-signature') sig: string,
    @Req() req: any,
    @Body() payload: any,
  ) {
    const rawBody = req.rawBody ? req.rawBody.toString('utf8') : JSON.stringify(payload);
    return this.financeService.processWebhook('CASHFREE', rawBody, sig, payload);
  }

  @Get('fee-structures')
  @UseGuards(JwtAuthGuard, TenantGuard)
  @ApiBearerAuth()
  listFeeStructures(@CurrentUser() user: any) {
    return this.financeService.listFeeStructures(user);
  }

  @Post('fee-structures')
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.TENANT_ADMIN, UserRole.ACCOUNTANT)
  @ApiBearerAuth()
  createFeeStructure(@CurrentUser() user: any, @Body() body: any) {
    return this.financeService.createFeeStructure(user, body);
  }

  @Get('transactions')
  @UseGuards(JwtAuthGuard, TenantGuard)
  @ApiBearerAuth()
  listTransactions(@CurrentUser() user: any) {
    return this.financeService.listTransactions(user);
  }

  @Post('orders')
  @UseGuards(JwtAuthGuard, TenantGuard)
  @ApiBearerAuth()
  createOrder(@CurrentUser() user: any, @Body() body: any) {
    return this.financeService.createGatewayOrder(user, body);
  }

  @Post('collect')
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.TENANT_ADMIN, UserRole.ACCOUNTANT)
  @ApiBearerAuth()
  collectPayment(@CurrentUser() user: any, @Body() body: any) {
    return this.financeService.collectPayment(user, body);
  }

  @Post('transactions/:id/refund')
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.ACCOUNTANT)
  @ApiBearerAuth()
  refund(@CurrentUser() user: any, @Param('id') id: string, @Body() body: any) {
    return this.financeService.refundTransaction(user, id, body);
  }

  @Patch('transactions/:id/reconcile')
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.ACCOUNTANT)
  @ApiBearerAuth()
  reconcile(@CurrentUser() user: any, @Param('id') id: string) {
    return this.financeService.reconcileTransaction(user, id);
  }

  @Get('accounts')
  @UseGuards(JwtAuthGuard, TenantGuard)
  @ApiBearerAuth()
  listAccounts(@CurrentUser() user: any) {
    return this.financeService.listAccounts(user);
  }

  @Post('journals')
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.ACCOUNTANT)
  @ApiBearerAuth()
  createJournal(@CurrentUser() user: any, @Body() body: any) {
    return this.financeService.createJournalEntry(user, body);
  }

  @Get('reports/trial-balance')
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.ACCOUNTANT, UserRole.PRINCIPAL)
  @ApiBearerAuth()
  trialBalance(@CurrentUser() user: any) {
    return this.financeService.getTrialBalance(user);
  }

  @Get('reports/balance-sheet')
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.ACCOUNTANT, UserRole.PRINCIPAL)
  @ApiBearerAuth()
  balanceSheet(@CurrentUser() user: any) {
    return this.financeService.getBalanceSheet(user);
  }
}
