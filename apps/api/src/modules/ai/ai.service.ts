import { Injectable, BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { UserRole } from '@prisma/client';
import { checkChildSafety, detectPromptInjection, redactPii } from '../../common/crypto/security.util';

@Injectable()
export class AiService {
  constructor(private prisma: PrismaService) {}

  async getStatus(user: any) {
    const tenant = user.tenantId
      ? await this.prisma.tenant.findUnique({ where: { id: user.tenantId } })
      : null;
    const [usedAgg, ledgerAgg] = await Promise.all([
      this.prisma.aiUsageLog.aggregate({
        where: user.role === UserRole.SUPER_ADMIN ? {} : { tenantId: user.tenantId },
        _sum: { totalTokens: true, estimatedCostUsd: true },
      }),
      this.prisma.aiCreditLedger.aggregate({
        where: user.role === UserRole.SUPER_ADMIN ? {} : { tenantId: user.tenantId },
        _sum: { creditsDelta: true, amountBilled: true },
      }),
    ]);

    const openAiReady = Boolean(process.env.OPENAI_API_KEY);
    const geminiReady = Boolean(process.env.GEMINI_API_KEY);

    return {
      providers: {
        openai: { configured: openAiReady, blocker: openAiReady ? null : 'OPENAI_API_KEY not configured in environment' },
        gemini: { configured: geminiReady, blocker: geminiReady ? null : 'GEMINI_API_KEY not configured in environment' },
      },
      monthlyQuota: tenant?.aiMonthlyCredits || 5000,
      creditBalance: (tenant?.aiMonthlyCredits || 5000) + (ledgerAgg._sum.creditsDelta || 0),
      tokensUsed: usedAgg._sum.totalTokens || 0,
      estimatedCostUsd: Number(usedAgg._sum.estimatedCostUsd || 0),
    };
  }

  async topUpCredits(user: any, dto: { tenantId?: string; credits: number; amountBilled?: number; notes?: string }) {
    const tenantId = user.role === UserRole.SUPER_ADMIN && dto.tenantId ? dto.tenantId : user.tenantId;
    if (!tenantId) throw new BadRequestException('tenantId required');
    const credits = Number(dto.credits);
    if (!(credits > 0)) throw new BadRequestException('credits must be positive');

    const entry = await this.prisma.aiCreditLedger.create({
      data: {
        tenantId,
        institutionId: user.institutionId || null,
        entryType: 'TOP_UP',
        creditsDelta: credits,
        amountBilled: Number(dto.amountBilled || 0),
        notes: dto.notes || 'AI Credit Top-Up',
      },
    });
    return { success: true, data: entry };
  }

  async generate(
    user: any,
    dto: {
      institutionId?: string;
      provider?: 'OPENAI' | 'GEMINI';
      taskType: 'TUTOR' | 'TEACHER_ASSISTANT' | 'LESSON_PLAN' | 'QUESTION_PAPER' | 'PARENT_SUMMARY' | 'CAREER';
      language?: 'EN' | 'TA';
      prompt: string;
      requireHumanReview?: boolean;
    },
  ) {
    const tenantId = user.tenantId;
    const institutionId = dto.institutionId || user.institutionId;
    if (!tenantId) throw new BadRequestException('Tenant context required');

    // 1. Prompt Injection Protection
    const injection = detectPromptInjection(dto.prompt);
    if (!injection.safe) {
      await this.prisma.aiUsageLog.create({
        data: {
          tenantId,
          institutionId,
          userId: user.id,
          provider: 'BLOCKED',
          model: 'PROMPT_INJECTION_GUARD',
          taskType: dto.taskType,
          language: dto.language || 'EN',
          safetyFlagged: true,
          success: false,
        },
      });
      throw new ForbiddenException(injection.reason);
    }

    // 2. Child safety filter
    const safety = checkChildSafety(dto.prompt);
    if (!safety.safe) {
      await this.prisma.aiUsageLog.create({
        data: {
          tenantId,
          institutionId,
          userId: user.id,
          provider: 'BLOCKED',
          model: 'SAFETY_POLICY',
          taskType: dto.taskType,
          language: dto.language || 'EN',
          safetyFlagged: true,
          success: false,
        },
      });
      throw new ForbiddenException(safety.reason);
    }

    // 3. PII Redaction before any external AI transmission
    const { sanitized, piiFound } = redactPii(dto.prompt);

    // 4. Enforce tenant AI credit limit
    const status = await this.getStatus(user);
    if (status.creditBalance <= 0) {
      throw new ForbiddenException('Institution AI credits exhausted. Please purchase an AI credit add-on.');
    }

    // 5. Institutional Knowledge Base Context Lookup
    const kbDocs = institutionId
      ? await this.prisma.aiKnowledgeDoc.findMany({
          where: { institutionId },
          take: 3,
          orderBy: { createdAt: 'desc' },
        })
      : [];
    const kbContext = kbDocs.map((d) => `[${d.title}]: ${d.content.slice(0, 400)}`).join('\n');

    const langDirective = dto.language === 'TA' ? 'Respond clearly in Tamil (தமிழ்).' : 'Respond clearly in English.';
    const systemInstruction = `You are SwordNex AI Education Assistant (${dto.taskType}). ${langDirective} Maintain age-appropriate child-safe pedagogy. Institution KB:\n${kbContext}`;

    const chosen = dto.provider || (process.env.GEMINI_API_KEY ? 'GEMINI' : 'OPENAI');

    if (chosen === 'OPENAI' && process.env.OPENAI_API_KEY) {
      const resp = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          messages: [
            { role: 'system', content: systemInstruction },
            { role: 'user', content: sanitized },
          ],
        }),
      });
      if (!resp.ok) {
        throw new BadRequestException(`OpenAI provider error: HTTP ${resp.status}`);
      }
      const data: any = await resp.json();
      const output = data.choices?.[0]?.message?.content || '';
      const totalTokens = data.usage?.total_tokens || 0;
      const costUsd = (totalTokens / 1_000_000) * 0.6;

      await this.prisma.aiUsageLog.create({
        data: {
          tenantId,
          institutionId,
          userId: user.id,
          provider: 'OPENAI',
          model: 'gpt-4o-mini',
          taskType: dto.taskType,
          language: dto.language || 'EN',
          promptTokens: data.usage?.prompt_tokens || 0,
          completionTokens: data.usage?.completion_tokens || 0,
          totalTokens,
          estimatedCostUsd: costUsd,
          piiRedacted: piiFound,
          success: true,
        },
      });
      await this.prisma.aiCreditLedger.create({
        data: { tenantId, institutionId, entryType: 'CONSUMPTION', creditsDelta: -Math.max(1, Math.ceil(totalTokens / 500)), notes: dto.taskType },
      });

      let reviewItem = null;
      if (dto.requireHumanReview && institutionId) {
        reviewItem = await this.prisma.aiReviewItem.create({
          data: { tenantId, institutionId, userId: user.id, taskType: dto.taskType, prompt: sanitized, output },
        });
      }

      return { success: true, provider: 'OPENAI', piiRedacted: piiFound, output, reviewItem };
    }

    if (chosen === 'GEMINI' && process.env.GEMINI_API_KEY) {
      const model = 'gemini-2.0-flash';
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${process.env.GEMINI_API_KEY}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: `${systemInstruction}\n\nRequest: ${sanitized}` }] }],
          }),
        },
      );
      if (!resp.ok) {
        throw new BadRequestException(`Gemini provider error: HTTP ${resp.status}`);
      }
      const data: any = await resp.json();
      const output = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const totalTokens = data.usageMetadata?.totalTokenCount || 0;
      const costUsd = (totalTokens / 1_000_000) * 0.3;

      await this.prisma.aiUsageLog.create({
        data: {
          tenantId,
          institutionId,
          userId: user.id,
          provider: 'GEMINI',
          model,
          taskType: dto.taskType,
          language: dto.language || 'EN',
          promptTokens: data.usageMetadata?.promptTokenCount || 0,
          completionTokens: data.usageMetadata?.candidatesTokenCount || 0,
          totalTokens,
          estimatedCostUsd: costUsd,
          piiRedacted: piiFound,
          success: true,
        },
      });
      await this.prisma.aiCreditLedger.create({
        data: { tenantId, institutionId, entryType: 'CONSUMPTION', creditsDelta: -Math.max(1, Math.ceil(totalTokens / 500)), notes: dto.taskType },
      });

      let reviewItem = null;
      if (dto.requireHumanReview && institutionId) {
        reviewItem = await this.prisma.aiReviewItem.create({
          data: { tenantId, institutionId, userId: user.id, taskType: dto.taskType, prompt: sanitized, output },
        });
      }

      return { success: true, provider: 'GEMINI', piiRedacted: piiFound, output, reviewItem };
    }

    // Never fake LLM responses when API credentials are missing
    await this.prisma.aiUsageLog.create({
      data: {
        tenantId,
        institutionId,
        userId: user.id,
        provider: 'BLOCKED',
        model: 'NONE',
        taskType: dto.taskType,
        language: dto.language || 'EN',
        piiRedacted: piiFound,
        success: false,
      },
    });

    return {
      success: false,
      providerConfigured: false,
      piiRedacted: piiFound,
      safetyPassed: true,
      promptInjectionChecked: true,
      blocker: `External AI credential required: configure OPENAI_API_KEY or GEMINI_API_KEY in environment to execute live ${dto.taskType} generation.`,
      matchedKnowledgeDocs: kbDocs.map((d) => ({ id: d.id, title: d.title, category: d.category })),
    };
  }

  async listKnowledgeBase(user: any) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    return this.prisma.aiKnowledgeDoc.findMany({
      where: isSuperAdmin ? {} : { tenantId: user.tenantId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async addKnowledgeDoc(user: any, dto: { institutionId?: string; title: string; category: string; content: string }) {
    const instId = dto.institutionId || user.institutionId;
    if (!instId) throw new BadRequestException('institutionId required');
    const inst = await this.prisma.institution.findUnique({ where: { id: instId } });
    if (!inst) throw new NotFoundException('Institution not found');
    const doc = await this.prisma.aiKnowledgeDoc.create({
      data: {
        tenantId: inst.tenantId,
        institutionId: inst.id,
        title: dto.title,
        category: dto.category || 'SYLLABUS',
        content: dto.content,
      },
    });
    return { success: true, data: doc };
  }

  async listReviews(user: any) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    return this.prisma.aiReviewItem.findMany({
      where: isSuperAdmin ? {} : { tenantId: user.tenantId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async decideReview(user: any, id: string, status: 'APPROVED' | 'REJECTED') {
    const item = await this.prisma.aiReviewItem.findUnique({ where: { id } });
    if (!item) throw new NotFoundException('Review item not found');
    if (user.role !== UserRole.SUPER_ADMIN && item.tenantId !== user.tenantId) {
      throw new ForbiddenException('Cross-tenant access denied');
    }
    const updated = await this.prisma.aiReviewItem.update({
      where: { id },
      data: { reviewStatus: status, reviewedById: user.id },
    });
    return { success: true, data: updated };
  }
}
