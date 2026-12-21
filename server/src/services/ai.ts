import { generateText, NoObjectGeneratedError, Output } from 'ai';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { z } from 'zod';

export function readConfig(env: NodeJS.ProcessEnv = process.env) {
  for (const key of ['MODEL','LLM_API_KEY','LLM_BASE_URL']) if (!env[key]?.trim()) throw new Error(`Thiếu biến môi trường bắt buộc: ${key}`);
  let baseURL: URL;
  try { baseURL = new URL(env.LLM_BASE_URL!); } catch { throw new Error('LLM_BASE_URL không hợp lệ.'); }
  if (!['http:','https:'].includes(baseURL.protocol)) throw new Error('LLM_BASE_URL phải là URL HTTP/HTTPS.');
  const port = Number(env.PORT || 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT không hợp lệ.');
  return {model:env.MODEL!, apiKey:env.LLM_API_KEY!, baseURL:baseURL.toString(), port, origins:(env.ALLOWED_ORIGINS || '').split(',').map(s=>s.trim()).filter(Boolean)};
}
export type Config = ReturnType<typeof readConfig>;
export async function askAI<T>(config: Config, schema: z.ZodType<T>, system: string, input: unknown): Promise<T> {
  const model = createOpenAICompatible({name:'compatible',baseURL:config.baseURL,apiKey:config.apiKey,supportsStructuredOutputs:false})(config.model);
  const abortSignal = AbortSignal.timeout(20000);
  const prompt = JSON.stringify(input);
  const jsonSystem = `${system}\nChỉ trả một đối tượng JSON đúng schema sau, gồm các mô tả hướng dẫn tiếng Việt:\n${JSON.stringify(z.toJSONSchema(schema, {unrepresentable:'any'}))}`;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const result = await generateText({model,system:jsonSystem,prompt,abortSignal,maxRetries:0,output:Output.json()});
      return schema.parse(result.output);
    } catch (error) {
      if (abortSignal.aborted || !(NoObjectGeneratedError.isInstance(error) || error instanceof z.ZodError)) {
        throw new Error('Không thể gọi dịch vụ AI.', {cause:error});
      }
    }
  }
  throw new Error('AI không trả JSON đúng schema.');
}
