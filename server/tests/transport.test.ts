import { afterEach, expect, it, vi } from 'vitest';
import { askAI } from '../src/services/ai.js';
import { classifyOutput } from '../src/schemas/classify.js';
afterEach(()=>vi.unstubAllGlobals());
it('sends json_schema then json_object over the compatible endpoint without real AI',async()=>{
  const formats:unknown[]=[];
  vi.stubGlobal('fetch',vi.fn(async(_url:unknown,init:RequestInit)=>{
    const request=JSON.parse(String(init.body));
    formats.push(request.response_format.type);
    if(formats.length===1) return new Response(JSON.stringify({error:{message:'json_schema is not supported'}}),{status:400,headers:{'Content-Type':'application/json'}});
    return new Response(JSON.stringify({id:'mock',created:1,model:'mock',choices:[{index:0,message:{role:'assistant',content:JSON.stringify({loai:'thong_bao_chung',khan:false,do_tin_cay:.9,ly_do:'Chỉ để biết'})},finish_reason:'stop'}],usage:{prompt_tokens:1,completion_tokens:1,total_tokens:2}}),{headers:{'Content-Type':'application/json'}});
  }));
  const result=await askAI({model:'mock',apiKey:'test',baseURL:'https://example.com/v1',port:3000,origins:[]},classifyOutput,'Phân loại',{});
  expect(result.loai).toBe('thong_bao_chung');
  expect(formats).toEqual(['json_schema','json_object']);
});
