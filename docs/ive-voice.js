// IVE transports speech requests to your own model server; it never switches engines.
function endpoint(base,route){
 const raw=(base||'').trim();
 if(!raw)return new URL('/api/ive/'+route,location.origin);
 const u=new URL(raw);
 if(u.username||u.password||u.search||u.hash)throw Error('Use the server origin only, without credentials, query or fragment.');
 if(u.protocol!=='https:'&&!(u.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(u.hostname)))throw Error('Use HTTPS for a remote voice server.');
 return new URL('/api/ive/'+route,u.origin);
}
export async function checkIVE(base='',token='',timeout=3500){
 const r=await fetch(endpoint(base,'health'),{cache:'no-store',signal:AbortSignal.timeout(timeout),headers:token?{Authorization:'Bearer '+token}:{}});
 if(!r.ok)throw Error('Voice server unavailable ('+r.status+')');
 const data=await r.json();
 if(data.engine!=='IVE'||data.revision!=='ive-v1')throw Error('This is not a compatible IntelliNarrate Voice Engine.');
 return data;
}
export async function generateIVE(text,options={},onPhase=()=>{}){
 const {base='',token='',voice='Serena',speed=1,style='natural',tone='measured',strength=.7,emphasis=''}=options;
 onPhase('Generating narration on your private voice engine…');
 const r=await fetch(endpoint(base,'synthesize'),{method:'POST',cache:'no-store',signal:AbortSignal.timeout(540000),headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify({text,voice,speed,style,tone,strength,emphasis:String(emphasis).slice(0,240)})});
 if(!r.ok){let message='Voice server failed ('+r.status+')';try{const d=await r.json();if(typeof d.detail==='string')message=d.detail}catch{}throw Error(message)}
 if(!(r.headers.get('Content-Type')||'').includes('audio/wav'))throw Error('Voice server did not return WAV audio.');
 const bytes=await r.arrayBuffer();const v=new Uint8Array(bytes);
 if(v.length<=44||String.fromCharCode(...v.subarray(0,4))!=='RIFF'||String.fromCharCode(...v.subarray(8,12))!=='WAVE')throw Error('Voice engine returned invalid WAV audio.');
 return bytes;
}
