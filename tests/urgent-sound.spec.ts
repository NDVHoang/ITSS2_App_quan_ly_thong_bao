import {test, expect} from '@playwright/test';
import type {Page} from '@playwright/test';

async function enableSound(page:Page) {
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now()+1000));
  await page.goto('/');
  await page.getByRole('button',{name:'Để sau',exact:true}).click();
  await page.getByRole('link',{name:'Nguồn tin',exact:true}).click();
  await page.getByLabel('Âm thanh thông báo').check();
  await page.getByRole('link',{name:'Trang chủ',exact:true}).click();
}

test('Âm khẩn render thực: ba nhịp chuông rõ ràng, đổi cao độ, khoảng nghỉ rõ, kết thúc sau khoảng 1,3 giây',async({page})=>{
  await page.addInitScript(()=>{
    const sampleRate=48000;
    const audio=new OfflineAudioContext(1,sampleRate*2,sampleRate);
    class OfflineAlertAudio {
      state='running';sampleRate=audio.sampleRate;destination=audio.destination;
      get currentTime(){return audio.currentTime;}
      resume(){return Promise.resolve();}
      createBuffer(channels:number,length:number,rate:number){return audio.createBuffer(channels,length,rate);}
      createBufferSource(){return audio.createBufferSource();}
      createOscillator(){return audio.createOscillator();}
      createGain(){return audio.createGain();}
    }
    Object.defineProperty(window,'AudioContext',{value:OfflineAlertAudio});
    Object.defineProperty(window,'renderUrgentAlert',{value:async()=>{
      const buffer=await audio.startRendering();
      const samples=buffer.getChannelData(0);
      function measure(from:number,to:number) {
        const values=samples.subarray(Math.floor(from*sampleRate),Math.floor(to*sampleRate));
        let energy=0,crossings=0,peak=0;
        for(let i=0;i<values.length;i++) {
          energy+=values[i]*values[i];peak=Math.max(peak,Math.abs(values[i]));
          if(i && (values[i]>=0)!==(values[i-1]>=0))crossings++;
        }
        return {rms:Math.sqrt(energy/values.length),frequency:crossings/(2*(to-from)),peak};
      }
      return {
        pulses:[0,.48,.96].map(at=>({
          low:measure(.02+at+.03,.02+at+.10),
          high:measure(.02+at+.20,.02+at+.30),
        })),
        gaps:[[.45,.47],[.93,.95],[1.50,1.90]].map(([from,to])=>measure(from,to)),
        whole:measure(0,2),
      };
    }});
  });
  await enableSound(page);
  await page.getByRole('region',{name:'Bảng điều khiển mô phỏng',exact:true}).getByRole('button',{name:'Gửi thông báo khẩn cấp',exact:true}).click();
  await expect(page.getByRole('alert', {name:'Thông báo hệ thống mô phỏng'})).toBeVisible();
  const result=await page.evaluate('window.renderUrgentAlert()') as {pulses:{low:{rms:number;frequency:number};high:{rms:number;frequency:number}}[];gaps:{rms:number}[];whole:{peak:number}};
  expect(result.pulses).toHaveLength(3);
  for(const pulse of result.pulses) {
    expect(pulse.low.rms).toBeGreaterThan(.12);
    expect(pulse.high.rms).toBeGreaterThan(.12);
    expect(pulse.high.frequency).toBeGreaterThan(pulse.low.frequency + 250);
  }
  for(const gap of result.gaps)expect(gap.rms).toBeLessThan(.0001);
  expect(result.whole.peak).toBeLessThanOrEqual(.40);
  expect(result.whole.peak).toBeGreaterThan(.26);
});

test('Âm khẩn dọn tài nguyên sau khi phát, mỗi ID mới chỉ khởi động một chuỗi',async({page})=>{
  await page.addInitScript(()=>{
    let started=0,stopped=0,disconnected=0;
    const ended:(()=>void)[]=[];
    class AudioMock {
      state='running';currentTime=0;sampleRate=48000;destination={};
      resume(){return Promise.resolve();}
      createBuffer(){return {};}
      createBufferSource(){return {buffer:null,connect(){},start(){}};}
      createOscillator(){
        const tone={frequency:{setValueAtTime(){},linearRampToValueAtTime(){}},onended:(()=>{}) as (()=>void)|null,connect(){},disconnect(){disconnected++;},start(){started++;},stop(){stopped++;ended.push(()=>tone.onended?.());}};
        return tone;
      }
      createGain(){return {gain:{setValueAtTime(){},linearRampToValueAtTime(){}},connect(){},disconnect(){disconnected++;}};}
    }
    Object.defineProperty(window,'AudioContext',{value:AudioMock});
    Object.defineProperty(window,'alertAudioStats',{value:()=>({started,stopped,disconnected})});
    Object.defineProperty(window,'finishAlertAudio',{value:()=>{ended.splice(0).forEach(done=>done());}});
  });
  await enableSound(page);
  const panel=page.getByRole('region',{name:'Bảng điều khiển mô phỏng',exact:true});
  await panel.getByRole('button',{name:'Gửi thông báo khẩn cấp',exact:true}).click();
  await page.getByRole('link',{name:'Thông báo',exact:true}).click();
  await page.clock.fastForward(8500);
  await page.locator('.notification-item').filter({hasText:'Đổi giờ thực hành'}).first().click();
  expect(await page.evaluate('window.alertAudioStats()')).toEqual({started:1,stopped:1,disconnected:0});
  await page.evaluate('window.finishAlertAudio()');
  expect(await page.evaluate('window.alertAudioStats()')).toEqual({started:1,stopped:1,disconnected:2});
  await page.getByRole('link',{name:'Trang chủ',exact:true}).click();
  await panel.getByRole('button',{name:'Gửi thông báo khẩn cấp',exact:true}).click();
  expect(await page.evaluate('window.alertAudioStats()')).toEqual({started:2,stopped:2,disconnected:2});
  await page.evaluate('window.finishAlertAudio()');
  expect(await page.evaluate('window.alertAudioStats()')).toEqual({started:2,stopped:2,disconnected:4});
});
