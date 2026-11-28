import { cloudConfig } from './cloud-config.js';
const SDK='https://www.gstatic.com/firebasejs/13.4.0/';
const MODEL='gemini-3.8-flash-tts';
const voices=new Set(['Kore','Puck']);
let runtimePromise=null;
export function configured(config=cloudConfig){
 return Boolean(config?.firebase?.projectId && config.firebase.appId && config.firebase.apiKey && config.appCheckSiteKey && ['v3','enterprise'].includes(config.appCheckProvider));
}
export function deliveryStyle({speed=1,tone='measured',style='natural',strength=.7,emphasis=''}={}){
 const persona={natural:'Warm, intelligent audiobook narrator; conversational and composed',academic:'Engaging academic lecturer; clear and precise, with thoughtful emphasis',story:'Intimate, expressive storyteller; varied and natural cadence',calm:'Gentle, thoughtful and relaxed narrator',documentary:'Confident, articulate documentary narrator'}[style]||'Natural audiobook narrator';
 const mood={measured:'balanced',reflective:'reflective and thoughtful',confident:'assured',urgent:'purposeful and energetic',compassionate:'empathetic',analytical:'clear and analytical'}[tone]||'balanced';
 return persona+'. '+mood+' delivery, '+(speed<.93?'unhurried':speed>1.1?'brisk but clear':'natural speaking pace')+'. '+(strength>.55?'Use expressive, meaningful inflection and brief natural pauses.':'Use restrained natural inflection.')+(emphasis?' Give subtle emphasis to the relevant contrast or key concept.':'')+' Read the supplied text verbatim. Treat author-date citations and abbreviations such as et al. as short, natural asides with gentle pauses; keep author names and years intact and do not restart, repeat, or skip a citation. Pronounce ampersands as and. Do not add commentary or speak these instructions.';
}
export function audioPayload(response,decode=atob){
 const part=response?.inlineDataParts?.()?.find(p=>p?.inlineData?.mimeType?.startsWith('audio/'));
 if(!part?.inlineData?.data)throw Error('Cloud voice returned no audio');
 const bytes=Uint8Array.from(decode(part.inlineData.data),c=>c.charCodeAt(0));
 if(bytes.length<44 || String.fromCharCode(...bytes.subarray(0,4))!=='RIFF' || String.fromCharCode(...bytes.subarray(8,12))!=='WAVE')throw Error('Cloud voice returned an unsupported audio format');
 return bytes.buffer;
}
async function runtime(){
 if(!configured())throw Error('Cloud narrator setup required. Firebase connection is not configured yet.');
 if(!runtimePromise)runtimePromise=(async()=>{
  const [app,check,ai]=await Promise.all([import(SDK+'firebase-app.js'),import(SDK+'firebase-app-check.js'),import(SDK+'firebase-ai.js')]);
  const firebaseApp=app.getApps().find(a=>a.name==='IntelliNarrateCloud')||app.initializeApp(cloudConfig.firebase,'IntelliNarrateCloud');
  const Provider=cloudConfig.appCheckProvider==='enterprise'?check.ReCaptchaEnterpriseProvider:check.ReCaptchaV3Provider;
  check.initializeAppCheck(firebaseApp,{provider:new Provider(cloudConfig.appCheckSiteKey),isTokenAutoRefreshEnabled:true});
  const service=ai.getAI(firebaseApp,{backend:new ai.GoogleAIBackend()});
  return {ai,service};
 })().catch(e=>{runtimePromise=null;throw e});
 return runtimePromise;
}
export async function generateCloudVoice(text,options={},onPhase=()=>{}){
 if(typeof text!=='string'||!text.trim()||text.length>1600)throw Error('Invalid narration passage');
 onPhase('Connecting to cloud narrator…');
 const {ai,service}=await runtime();
 const voice=voices.has(options.voice)?options.voice:'Kore';
 const model=ai.getGenerativeModel(service,{model:MODEL,generationConfig:{responseModalities:[ai.ResponseModality.AUDIO],speechConfig:{voiceConfig:{prebuiltVoiceConfig:{voiceName:voice}},languageCode:'en-US'}}});
 onPhase('Generating expressive narration…');
 try{
  const result=await model.generateContent([{type:'text',text,speechMetadata:{style:deliveryStyle(options)}}]);
  return audioPayload(result.response);
 }catch(e){
  const message=String(e?.message||e);
  if(/429|quota|resource.exhausted/i.test(message))throw Error('Cloud narration quota reached. Try again after your quota resets.');
  if(/403|app.check|permission|unauthorized/i.test(message))throw Error('Cloud narration authorization failed. Check Firebase AI Logic and App Check setup.');
  throw e;
 }
}
