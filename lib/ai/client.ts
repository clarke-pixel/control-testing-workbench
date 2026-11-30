// AI provider. The real implementation calls the Claude API through the official
// SDK; tests inject a fake with setAiProvider(). Never log prompt or evidence
// content: only model, prompt version and token usage reach the audit log.
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import { aiPricing } from "@/config/ai-pricing";
import { db } from "@/lib/db";
import { AiDisabledError, AiNotConfiguredError, AiResponseError } from "./errors";

export interface AiUsage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
}

export interface StructuredRequest<T extends z.ZodType> {
  system: string;
  user: string;
  schema: T;
  effort?: "low" | "medium" | "high" | "xhigh" | "max";
  maxTokens?: number;
}

export interface StructuredResult<T> {
  output: T;
  model: string;
  usage: AiUsage;
  costUsd: number | null;
}

export interface AiProvider {
  structured<T extends z.ZodType>(req: StructuredRequest<T>): Promise<StructuredResult<z.infer<T>>>;
}

export function costOf(model: string, u: AiUsage): number | null {
  const p = aiPricing[model];
  if (!p) return null;
  const perM = (tokens: number, rate: number | undefined) => (tokens * (rate ?? 0)) / 1_000_000;
  return perM(u.inputTokens, p.input) + perM(u.outputTokens, p.output) + perM(u.cacheReadTokens, p.cacheRead ?? p.input) + perM(u.cacheWriteTokens, p.cacheWrite ?? p.input);
}

class AnthropicProvider implements AiProvider {
  private client: Anthropic;
  constructor(private model: string) {
    // Reads ANTHROPIC_API_KEY from the server environment. Retries 429/5xx with backoff.
    this.client = new Anthropic({ maxRetries: 4 });
  }

  async structured<T extends z.ZodType>(req: StructuredRequest<T>): Promise<StructuredResult<z.infer<T>>> {
    const response = await this.client.beta.messages.parse({
      model: this.model,
      max_tokens: req.maxTokens ?? 16000,
      thinking: { type: "adaptive" },
      output_config: { effort: req.effort ?? "medium", format: betaZodOutputFormat(req.schema) },
      // Server-side fallback if the model declines; routed by the API.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: req.system,
      messages: [{ role: "user", content: req.user }],
    });
    if (response.stop_reason === "refusal") throw new AiResponseError("The model declined this request.");
    if (response.stop_reason === "max_tokens") throw new AiResponseError("The model's response was cut off (max tokens).");
    if (!response.parsed_output) throw new AiResponseError("The model's response did not match the expected structure.");
    const usage: AiUsage = {
      inputTokens: response.usage.input_tokens,
      outputTokens: response.usage.output_tokens,
      cacheReadTokens: response.usage.cache_read_input_tokens ?? 0,
      cacheWriteTokens: response.usage.cache_creation_input_tokens ?? 0,
    };
    return { output: response.parsed_output as z.infer<T>, model: response.model, usage, costUsd: costOf(response.model, usage) };
  }
}

let override: AiProvider | null = null;

/** Tests only: replace the provider. Pass null to restore the real one. */
export function setAiProvider(p: AiProvider | null) {
  override = p;
}

export async function isAiEnabled(): Promise<boolean> {
  const s = await db.setting.findUnique({ where: { key: "aiEnabled" } });
  return s ? s.value === true : true;
}

/** The configured provider. Throws if AI is switched off or not configured. */
export async function aiProvider(): Promise<AiProvider> {
  if (!(await isAiEnabled())) throw new AiDisabledError();
  if (override) return override;
  const model = process.env.ANTHROPIC_MODEL;
  if (!model) throw new AiNotConfiguredError("ANTHROPIC_MODEL");
  if (!process.env.ANTHROPIC_API_KEY) throw new AiNotConfiguredError("ANTHROPIC_API_KEY");
  return new AnthropicProvider(model);
}
