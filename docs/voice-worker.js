let current=null,model=null,tail=Promise.resolve();
const supertonicId='onnx-community/Supertonic-TTS-ONNX';
const progress=p=>{if(p.status==='progress'&&Number.isFinite(p.progress))self.postMessage({type:'progress',progress:p.progress,file:p.file})};
async function load(engine,precision){
 const key=engine+':'+precision;
 if(current===key&&model)return model;
 if(model){await model.dispose?.();model=null;current=null}
 if(engine==='supertonic'){
  const {pipeline,env}=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1');
  env.allowLocalModels=false;env.backends.onnx.wasm.numThreads=1;
  model=await pipeline('text-to-speech',supertonicId,{device:'wasm',dtype:'fp32',use_external_data_format:true,progress_callback:progress});
 }else{
  const {KokoroTTS}=await import('https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/dist/kokoro.web.js');
  model=await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX',{dtype:precision==='studio'?'fp32':'q8',device:'wasm',progress_callback:progress});
 }
 current=key;return model;
}
self.onmessage=({data:m})=>{tail=tail.catch(()=>{}).then(async()=>{try{
 const tts=await load(m.engine,m.precision);let raw;
 if(m.engine==='supertonic')raw=await tts(m.text,{speaker_embeddings:'https://huggingface.co/'+supertonicId+'/resolve/main/voices/'+(['F1','M1'].includes(m.voice)?m.voice:'F1')+'.bin',speed:Math.max(.8,Math.min(1.2,m.speed)),num_inference_steps:m.precision==='studio'?12:5});
 else raw=await tts.generate(m.text,{voice:m.voice,speed:m.speed});
 const buffer=await raw.toBlob().arrayBuffer();self.postMessage({type:'result',id:m.id,buffer},[buffer]);
}catch(e){self.postMessage({type:'error',id:m.id,error:String(e.message||e)})}})};
