import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1';
env.allowLocalModels=false;
env.backends.onnx.wasm.numThreads=1;
let engine;
async function ready(){
 if(!engine) engine=pipeline('text-generation','onnx-community/SmolLM2-360M-Instruct-ONNX',{device:'wasm',dtype:'q4',progress_callback:p=>{if(p.status==='progress')self.postMessage({type:'progress',progress:p.progress,file:p.file})}}).catch(e=>{engine=null;throw e});
 return engine;
}
self.onmessage=async({data:m})=>{
 try{
  const model=await ready();
  const result=await model(m.messages,{max_new_tokens:m.maxTokens||240,do_sample:false,return_full_text:false});
  let value=result[0].generated_text;
  if(Array.isArray(value))value=value.at(-1)?.content||'';
  self.postMessage({type:'result',id:m.id,value:String(value)});
 }catch(e){self.postMessage({type:'error',id:m.id,error:String(e.message||e)})}
};
