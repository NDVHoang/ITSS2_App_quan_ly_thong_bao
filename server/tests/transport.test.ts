import { afterEach, expect, it, vi } from 'vitest';
import { askAI } from '../src/services/ai.js';
import { classifyOutput } from '../src/schemas/classify.js';
const config={model:'mock',apiKey:'test',baseURL:'https://example.com/v1',port:3000,origins:[]};
afterEach(()=>vi.unstubAllGlobals());
it('sends json_object directly without a failed probe',async()=>{
  const formats:unknown[]=[];
  vi.stubGlobal('fetch',vi.fn(async(_url:unknown,init:RequestInit)=>{
    const request=JSON.parse(String(init.body));
    formats.push(request.response_format.type);
    return new Response(JSON.stringify({id:'mock',created:1,model:'mock',choices:[{index:0,message:{role:'assistant',content:JSON.stringify({loai:'thong_bao_chung',khan:false,do_tin_cay:.9,ly_do:'Chỉ để biết'})},finish_reason:'stop'}],usage:{prompt_tokens:1,completion_tokens:1,total_tokens:2}}),{headers:{'Content-Type':'application/json'}});
  }));
  const result=await askAI(config,classifyOutput,'Phân loại',{});
  expect(result.loai).toBe('thong_bao_chung');
  expect(formats).toEqual(['json_object']);
});

it('retries a malformed JSON response from the actual SDK once',async()=>{
  const send = vi.fn(async()=>new Response(JSON.stringify({id:'mock',created:1,model:'mock',
    choices:[{index:0,message:{role:'assistant',content:'not JSON'},finish_reason:'stop'}]}),
    {headers:{'Content-Type':'application/json'}}));
  vi.stubGlobal('fetch',send);
  await expect(askAI(config,classifyOutput,'Phân loại',{})).rejects.toThrow('AI không trả JSON đúng schema.');
  expect(send).toHaveBeenCalledTimes(2);
});
