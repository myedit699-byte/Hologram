// OPTIONAL: Cloudflare Worker for open AI conversation. The API key stays on the server.
// Add secret ANTHROPIC_API_KEY and variable ALLOWED_ORIGIN (e.g. https://yourname.github.io).
export default {
  async fetch(req, env) {
    const cors={'Access-Control-Allow-Origin':env.ALLOWED_ORIGIN,'Access-Control-Allow-Headers':'Content-Type','Access-Control-Allow-Methods':'POST,OPTIONS'};
    const reply=(o,s=200)=>new Response(JSON.stringify(o),{status:s,headers:{...cors,'Content-Type':'application/json'}});
    if(req.method==='OPTIONS')return new Response(null,{headers:cors});
    // Origin check stops other websites, not scripts: also set a spend limit and rate limiting.
    if(req.method!=='POST'||req.headers.get('Origin')!==env.ALLOWED_ORIGIN)return reply({error:'forbidden'},403);
    const {message}=await req.json().catch(()=>({}));
    if(typeof message!=='string'||!message||message.length>1000)return reply({error:'bad request'},400);
    const r=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',
      headers:{'content-type':'application/json','x-api-key':env.ANTHROPIC_API_KEY,'anthropic-version':'2023-06-01'},
      body:JSON.stringify({model:'claude-haiku-5-5',max_tokens:300,system:'You are JX, a concise, professional futuristic AI assistant. Reply in at most three short spoken sentences, no markdown.',messages:[{role:'user',content:message}]})});
    if(!r.ok)return reply({error:'upstream'},502);
    const j=await r.json();
    return reply({reply:j.content.filter(c=>c.type==='text').map(c=>c.text).join(' ')});
  }
};
