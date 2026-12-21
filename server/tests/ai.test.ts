import { beforeEach, expect, it, vi } from 'vitest';
vi.mock('ai',async importOriginal=>({...await importOriginal<typeof import('ai')>(),generateText:vi.fn()}));
import { generateText } from 'ai';
import { askAI } from '../src/services/ai.js';
import { classifyOutput } from '../src/schemas/classify.js';
const config={model:'mock',apiKey:'test',baseURL:'https://example.com/v1',port:3000,origins:[]};
const valid={loai:'thong_bao_chung',khan:false,do_tin_cay:.9,ly_do:'Chỉ để biết'};
beforeEach(()=>vi.resetAllMocks());
const response = (output:unknown) => ({output} as Awaited<ReturnType<typeof generateText>>);

it('sends the schema in the system prompt and accepts valid JSON on the first call',async()=>{
  vi.mocked(generateText).mockResolvedValueOnce(response(valid));
  expect(await askAI(config,classifyOutput,'Hướng dẫn',{})).toEqual(valid);
  expect(generateText).toHaveBeenCalledTimes(1);
  const request = vi.mocked(generateText).mock.calls[0][0];
  expect(request.system).toContain('Hướng dẫn');
  expect(request.system).toContain('Độ tin cậy');
  expect(request.maxRetries).toBe(0);
});
it('retries JSON that fails Zod validation only once',async()=>{
  vi.mocked(generateText).mockResolvedValueOnce(response({loai:'bad'})).mockResolvedValueOnce(response(valid));
  expect(await askAI(config,classifyOutput,'Hướng dẫn',{})).toEqual(valid);
  expect(generateText).toHaveBeenCalledTimes(2);
  expect(vi.mocked(generateText).mock.calls[0][0].abortSignal).toBe(vi.mocked(generateText).mock.calls[1][0].abortSignal);
});
it('fails after two invalid objects without exposing model text',async()=>{
  vi.mocked(generateText).mockResolvedValue(response({loai:'private notice'}));
  await expect(askAI(config,classifyOutput,'',{})).rejects.toThrow('AI không trả JSON đúng schema.');
  expect(generateText).toHaveBeenCalledTimes(2);
});
it.each(['401','503','network failure'])('does not retry provider errors: %s',async message=>{
  vi.mocked(generateText).mockRejectedValue(new Error(message));
  await expect(askAI(config,classifyOutput,'',{})).rejects.toThrow('Không thể gọi dịch vụ AI.');
  expect(generateText).toHaveBeenCalledTimes(1);
});
