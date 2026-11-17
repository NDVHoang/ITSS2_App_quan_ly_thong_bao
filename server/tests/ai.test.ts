import { beforeEach, expect, it, vi } from 'vitest';
vi.mock('ai',async importOriginal=>({...await importOriginal<typeof import('ai')>(),generateObject:vi.fn(),generateText:vi.fn()}));
import { generateObject, generateText } from 'ai';
import { askAI } from '../src/services/ai.js';
import { classifyOutput } from '../src/schemas/classify.js';
const config={model:'mock',apiKey:'test',baseURL:'https://example.com/v1',port:3000,origins:[]};
const valid={loai:'thong_bao_chung',khan:false,do_tin_cay:.9,ly_do:'Chỉ để biết'};
beforeEach(()=>vi.resetAllMocks());
it('uses generateObject and validates structured result',async()=>{
  vi.mocked(generateObject).mockResolvedValue({object:valid} as Awaited<ReturnType<typeof generateObject>>);
  expect(await askAI(config,classifyOutput,'Hướng dẫn',{})).toEqual(valid);
  expect(generateText).not.toHaveBeenCalled();
});
it('falls back only on unsupported schema, includes descriptions and retries malformed JSON once',async()=>{
  vi.mocked(generateObject).mockRejectedValue(new Error('json_schema is not supported'));
  vi.mocked(generateText).mockResolvedValueOnce({text:'{"loai":"bad"}'} as Awaited<ReturnType<typeof generateText>>).mockResolvedValueOnce({text:JSON.stringify(valid)} as Awaited<ReturnType<typeof generateText>>);
  expect(await askAI(config,classifyOutput,'Hướng dẫn',{})).toEqual(valid);
  expect(generateText).toHaveBeenCalledTimes(2);
  expect(vi.mocked(generateText).mock.calls[0][0].system).toContain('Độ tin cậy');
});
it('fails after two invalid JSON responses and does not expose model text',async()=>{
  vi.mocked(generateObject).mockRejectedValue(new Error('unsupported response_format json_schema'));
  vi.mocked(generateText).mockResolvedValue({text:'private notice'} as Awaited<ReturnType<typeof generateText>>);
  await expect(askAI(config,classifyOutput,'',{})).rejects.toThrow('AI không trả JSON đúng schema.');
  expect(generateText).toHaveBeenCalledTimes(2);
});
it('does not retry authentication/network failures in JSON mode',async()=>{
  vi.mocked(generateObject).mockRejectedValue(new Error('401'));
  await expect(askAI(config,classifyOutput,'',{})).rejects.toThrow();
  expect(generateText).not.toHaveBeenCalled();
});
