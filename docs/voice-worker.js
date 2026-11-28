// Safari-compatible iteration before any phonemizer or model import.
if(typeof ReadableStream!=='undefined'&&!ReadableStream.prototype[Symbol.asyncIterator]){
 Object.defineProperty(ReadableStream.prototype,Symbol.asyncIterator,{configurable:true,writable:true,value:async function*(){const reader=this.getReader();let complete=false;try{for(;;){const item=await reader.read();if(item.done){complete=true;return}yield item.value}}finally{try{if(!complete)await reader.cancel()}finally{reader.releaseLock()}}}});
}
let activeJob=null;
self.addEventListener('unhandledrejection',event=>{if(activeJob!==null){self.postMessage({type:'fatal',error:String(event.reason?.message||event.reason||'Voice dependency failed')});event.preventDefault()}});
let current=null,model=null,processor=null,Tensor=null,speaker=null,speakerId=null,tail=Promise.resolve();
const supertonicId='onnx-community/Supertonic-TTS-ONNX',chatterId='onnx-community/chatterbox-ONNX';
const phase=(phase,stage)=>self.postMessage({type:'phase',id:activeJob,phase,stage});
const progress=p=>{self.postMessage({type:'progress',id:activeJob,progress:Number.isFinite(p.progress)?p.progress:null,file:p.file,status:p.status,loaded:p.loaded,total:p.total})};
async function load(engine,precision){
 const key=engine+':'+precision;phase('Opening voice runtime','load');
 if(current===key&&model)return model;
 if(model){if(model.dispose)await model.dispose();else await model.model?.dispose?.();model=null;current=null}
 speaker=null;speakerId=null;processor=null;
 if(engine==='kitten'){if(!navigator.gpu)throw Error('Kitten needs WebGPU. Open in Safari 26 or a compatible desktop browser.');const lib=await import('https://cdn.jsdelivr.net/npm/kitten-tts-webgpu@0.1.1/+esm');if(typeof lib.textToSpeech!=='function')throw Error('Kitten voice runtime unavailable');model=lib;}else if(engine==='chatterbox'){
  const lib=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.0.0-next.2');
  lib.env.allowLocalModels=false;lib.env.backends.onnx.wasm.numThreads=1;Tensor=lib.Tensor;
  let device='wasm',languageDtype='q4';try{const adapter=await navigator.gpu?.requestAdapter();if(adapter){device='webgpu';if(adapter.features?.has('shader-f16'))languageDtype='q4f16'}}catch(e){}
  phase(device==='webgpu'?'Loading expressive voice with GPU acceleration':'Loading expressive voice on CPU (slow)','load');
  processor=await lib.AutoProcessor.from_pretrained(chatterId);
  model=await lib.ChatterboxModel.from_pretrained(chatterId,{device,dtype:{embed_tokens:'fp32',speech_encoder:'fp32',language_model:languageDtype,conditional_decoder:'fp32'},progress_callback:progress});
 }else if(engine==='supertonic'){
  const {pipeline,env}=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1');
  env.allowLocalModels=false;env.backends.onnx.wasm.numThreads=1;
  model=await pipeline('text-to-speech',supertonicId,{device:'wasm',progress_callback:progress});
 }else{
  const {KokoroTTS}=await import('https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/dist/kokoro.web.js');
  self.postMessage({type:'phase',phase:'Loading Kokoro model'});model=await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX',{dtype:precision==='studio'?'fp32':precision==='mobile'?'q4':'q8',device:'wasm',progress_callback:progress});
 }
 current=key;phase('Voice model initialized','ready');return model;
}
function wav(data,rate){let b=new ArrayBuffer(44+data.length*2),v=new DataView(b);const put=(i,s)=>{for(let j=0;j<s.length;j++)v.setUint8(i+j,s.charCodeAt(j))};put(0,'RIFF');v.setUint32(4,b.byteLength-8,true);put(8,'WAVE');put(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);put(36,'data');v.setUint32(40,data.length*2,true);for(let i=0;i<data.length;i++)v.setInt16(44+i*2,Math.round(Math.max(-1,Math.min(1,data[i]))*32767),true);return b}
self.onmessage=({data:m})=>{tail=tail.catch(()=>{}).then(async()=>{try{
 activeJob=m.id;const tts=await load(m.engine,m.precision);phase('Generating narration','synthesis');let raw,buffer;
 if(m.engine==='kitten'){let blob=await tts.textToSpeech(m.text,{voice:m.voice,model:m.precision==='studio'?'mini':m.precision==='mobile'?'nano':'micro',speed:Math.max(.5,Math.min(2,m.speed)),onProgress:phase=>self.postMessage({type:'phase',phase:String(phase)})});buffer=await blob.arrayBuffer();}else if(m.engine==='chatterbox'){
  if(!speaker||speakerId!==m.referenceId){phase('Preparing expressive voice','encode');if(!m.reference)throw Error('Add an authorized voice sample first');let pcm=new Float32Array(m.reference);speaker=await tts.encode_speech(new Tensor('float32',pcm,[1,pcm.length]));speakerId=m.referenceId}
  phase('Generating expressive narration','synthesis');const tokens=await processor._call(m.text);let waveform=await tts.generate({...tokens,...speaker,exaggeration:Math.max(0,Math.min(1.5,m.exaggeration??.5)),max_new_tokens:512});
  phase('Preparing audio output','decode');buffer=wav(waveform.data,24000);
 }else{
  if(m.engine==='supertonic')raw=await tts(m.text,{speaker_embeddings:'https://huggingface.co/'+supertonicId+'/resolve/main/voices/'+(['F1','M1'].includes(m.voice)?m.voice:'F1')+'.bin',speed:Math.max(.8,Math.min(1.2,m.speed)),num_inference_steps:m.precision==='studio'?12:5});
  else raw=await tts.generate(m.text,{voice:m.voice,speed:m.speed});
  if(raw.audio instanceof Float32Array)buffer=wav(raw.audio,raw.sampling_rate||24000);else if(raw.data instanceof Float32Array)buffer=wav(raw.data,raw.sampling_rate||24000);else buffer=await raw.toBlob().arrayBuffer();
 }
 self.postMessage({type:'result',id:m.id,buffer},[buffer]);
}catch(e){self.postMessage({type:'error',id:m.id,error:String(e.message||e)})}finally{activeJob=null}})};
