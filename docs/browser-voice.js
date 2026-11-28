// Browser-native IVE: Gradium Phonon 31M, Apache-2.0 weights.
// No narration API, local server, credentials, or browser speechSynthesis.
const CDN='https://cdn.jsdelivr.net/npm/phonon-tts@0.7.0/';
const MODEL='hf://gradium/phonon-31m-en@92741c5b07d085ff840e26fea8ce43110b87852f';
const ZOEY='https://huggingface.co/gradium/phonon-voices/resolve/main/voices/NbpkqMVS3CJeq2j8.safetensors';
let modelPromise=null,added=new Set(),tail=Promise.resolve(),runtime=null;
async function load(onPhase){
 if(!modelPromise)modelPromise=(async()=>{
  onPhase('Downloading browser narration model on first use…');
  const {PhononTTS}=await import(CDN+'index.js');
  runtime=await PhononTTS.load({lang:'en',model:MODEL,quant:'q8',device:'auto',cache:true,workerUrl:new URL('./browser-voice-worker.js?v=1',import.meta.url),onProgress:p=>onPhase('Preparing voice assets'+(p.total?' · '+Math.round(100*p.loaded/p.total)+'%':'…'))});
  onPhase('Browser narration ready · '+runtime.device);
  return runtime;
 })().catch(e=>{modelPromise=null;runtime=null;added.clear();throw e});
 return modelPromise;
}
// Waveform time scaling via overlap-add, retaining short pitch periods rather
// than resampling the entire utterance. Used because the model has no speed option.
export function stretchPCM(input,rate,speed){
 speed=Math.max(.65,Math.min(1.65,Number(speed)||1));
 if(Math.abs(speed-1)<.02||input.length<rate*.12)return input;
 const frame=Math.round(rate*.04),hop=Math.floor(frame/2),search=Math.round(rate*.008),target=Math.round(input.length/speed);
 const output=new Float32Array(target+frame),weight=new Float32Array(output.length);
 for(let dst=0;dst<target;dst+=hop){
  const expected=Math.max(0,Math.min(input.length-frame,Math.round(dst*speed)));let best=expected;
  if(dst>0&&dst+hop<target){let score=-Infinity;for(let src=Math.max(0,expected-search);src<=Math.min(input.length-frame,expected+search);src+=4){let xy=0,xx=1e-9,yy=1e-9;for(let j=0;j<hop;j+=4){let a=output[dst+j]/Math.max(weight[dst+j],1e-6),b=input[src+j];xy+=a*b;xx+=a*a;yy+=b*b}let c=xy/Math.sqrt(xx*yy);if(c>score){score=c;best=src}}}
  for(let j=0;j<frame&&best+j<input.length&&dst+j<output.length;j++){let w=dst===0&&j<hop?1:.5-.5*Math.cos(2*Math.PI*j/(frame-1));output[dst+j]+=input[best+j]*w;weight[dst+j]+=w}
 }
 for(let i=0;i<target;i++)output[i]/=Math.max(weight[i],1e-6);
 return output.slice(0,target);
}
export function wavPCM(samples,rate){
 if(!(samples instanceof Float32Array)||!samples.length||!Number.isFinite(rate)||rate<8000)throw Error('Browser narrator returned invalid samples.');
 const buf=new ArrayBuffer(44+samples.length*2),v=new DataView(buf);
 const str=(n,s)=>{for(let i=0;i<s.length;i++)v.setUint8(n+i,s.charCodeAt(i))};
 str(0,'RIFF');v.setUint32(4,buf.byteLength-8,true);str(8,'WAVE');str(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,samples.length*2,true);
 let peak=0;for(let i=0;i<samples.length;i++){if(!Number.isFinite(samples[i]))throw Error('Browser narrator returned invalid audio.');let x=Math.max(-1,Math.min(1,samples[i]));peak=Math.max(peak,Math.abs(x));v.setInt16(44+i*2,Math.round(x*(x<0?32768:32767)),true)}if(peak<.001)throw Error('Browser narrator generated silent audio.');return buf;
}
export function generateBrowserVoice(text,options={},onPhase=()=>{}){
 const job=tail.catch(()=>{}).then(async()=>{
  const tts=await load(onPhase);let voice=options.voice==='Zoey'?'Zoey':'default';
  if(voice==='Zoey'&&!added.has(voice)){await tts.addVoice(voice,ZOEY);added.add(voice)}
  onPhase('Generating speech directly in your browser…');
  const strength=Math.max(0,Math.min(1,Number(options.strength)||0));
  const temperature=.24+.12*strength;
  const pcm=await tts.synth(text,{voice,temperature,seed:42424242});
  return wavPCM(stretchPCM(pcm,tts.sampleRate,options.speed),tts.sampleRate);
 });tail=job;return job;
}
