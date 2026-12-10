import { generateObject, generateText, Output } from 'ai';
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
function unsupported(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const detail = error.message + ('responseBody' in error ? String(error.responseBody) : '');
  return /(?:json_schema|structured.?outputs?|response_format)/i.test(detail) && /(?:not support|unsupported|not available|invalid|unknown|unrecognized)/i.test(detail);
}
export async function askAI<T>(config: Config, schema: z.ZodType<T>, system: string, input: unknown): Promise<T> {
  const provider = (structured: boolean) => createOpenAICompatible({name:'compatible',baseURL:config.baseURL,apiKey:config.apiKey,supportsStructuredOutputs:structured})(config.model);
  const abortSignal = AbortSignal.timeout(20000);
  const prompt = JSON.stringify(input);
  try {
    const result = await generateObject({model:provider(true),schema,system,prompt,abortSignal,maxRetries:0});
    return schema.parse(result.object);
  } catch (error) {
    if (!unsupported(error)) throw new Error('AI không trả kết quả hợp lệ.', {cause:error});
  }
  const jsonSystem = `${system}\nChỉ trả một đối tượng JSON đúng schema sau, gồm các mô tả hướng dẫn tiếng Việt:\n${JSON.stringify(z.toJSONSchema(schema, {unrepresentable:'any'}))}`;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const result = await generateText({model:provider(false),system:jsonSystem,prompt,abortSignal,maxRetries:0,output:Output.json()});
      return schema.parse(JSON.parse(result.text));
    } catch {
      if (attempt === 1 || abortSignal.aborted) throw new Error('AI không trả JSON đúng schema.');
    }
  }
  throw new Error('AI không phản hồi.');
}
