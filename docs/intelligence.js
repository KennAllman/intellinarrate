import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1';
env.allowLocalModels=false;
env.backends.onnx.wasm.numThreads=1;
let engine, selected;
const models={balanced:'onnx-community/Qwen2.5-0.5B-Instruct',compact:'onnx-community/SmolLM2-360M-Instruct-ONNX',deep:'onnx-community/Qwen2.5-1.5B-Instruct'};
async function ready(choice){
 choice=models[choice]?choice:'balanced';
 if(engine&&selected===choice)return engine;
 if(engine){const prior=await engine.catch(()=>null);await prior?.dispose?.();engine=null;}
 selected=choice;
 engine=pipeline('text-generation',models[choice],{device:'wasm',dtype:'q4',progress_callback:p=>{if(p.status==='progress')self.postMessage({type:'progress',progress:p.progress,file:p.file})}}).catch(e=>{engine=null;throw e});
 return engine;
}
let queue=Promise.resolve();
self.onmessage=({data:m})=>{
 queue=queue.catch(()=>{}).then(async()=>{
 try{
  const model=await ready(m.model);
  const result=await model(m.messages,{max_new_tokens:Math.min(512,m.maxTokens||240),do_sample:false,return_full_text:false});
  let value=result[0].generated_text;
  if(Array.isArray(value))value=value.at(-1)?.content||'';
  self.postMessage({type:'result',id:m.id,value:String(value)});
 }catch(e){self.postMessage({type:'error',id:m.id,error:String(e.message||e)})}
 });
};
