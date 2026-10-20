// Anonymous, GET-only production smoke. Does not authenticate, call RPCs or mutate data.
// Usage: npm run verify:production:public
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const origin='https://shifthue.vn'
const paths=['/','/account','/manifest.webmanifest']
const outputs=[]
const maxBytes=1024*1024
async function limitedText(response){
  const reader=response.body?.getReader()
  if(!reader)return ''
  let size=0
  const buffers=[]
  try{
    while(true){
      const {done,value}=await reader.read()
      if(done)break
      size+=value.byteLength
      if(size>maxBytes)throw new Error('body over 1 MiB limit')
      buffers.push(value)
    }
  }finally{reader.releaseLock()}
  return new TextDecoder().decode(Buffer.concat(buffers))
}
async function inspect(path){
  let url=origin+path
  for(let redirect=0;redirect<=2;redirect++){
    const response=await fetch(url,{
      redirect:'manual',
      signal:AbortSignal.timeout(10000),
      headers:{'accept':'text/html,application/manifest+json,application/json'}
    })
    if([301,302,303,307,308].includes(response.status)){
      assert.ok(redirect<2,'Too many redirects')
      const location=response.headers.get('location')
      assert.ok(location,'Redirect missing Location')
      const next=new URL(location,url)
      assert.equal(next.origin,origin,'Refusing off-origin redirect')
      url=next.href
      continue
    }
    assert.equal(response.status,200,'Expected 200 for '+path+'; got '+response.status)
    const type=response.headers.get('content-type')||''
    const body=await limitedText(response)
    if(path==='/manifest.webmanifest'){
      assert.match(type,/json|manifest/i)
      const manifest=JSON.parse(body)
      assert.ok(manifest.name||manifest.short_name,'Missing manifest title')
    }else{
      assert.match(type,/text\/html/i)
      assert.ok(body.includes('<div id="root"></div>'),'HTML app root not found')
      assert.ok(body.includes('ShiftHuế'),'Site branding not found')
    }
    const csp=response.headers.get('content-security-policy')
    const frame=response.headers.get('x-frame-options')
    const nosniff=response.headers.get('x-content-type-options')
    assert.ok(csp?.includes('object-src'), 'Missing CSP object-src on '+path)
    assert.equal(nosniff?.toLowerCase(),'nosniff','Missing nosniff on '+path)
    assert.equal(frame?.toUpperCase(),'DENY','Missing frame protection on '+path)
    outputs.push({path,status:response.status,contentType:type.split(';')[0],securityHeaders:true})
    console.log('PASS PUBLIC',path,'HTTP 200 + security headers')
    return
  }
}
let failure=null
try{
  for(const path of paths)await inspect(path)
  console.log('PUBLIC READ-ONLY PASS',outputs.length+'/'+paths.length)
}catch(error){
  failure=error.message
  console.error('PUBLIC CHECK NOT VERIFIED:',failure)
  process.exitCode=1
}
const evidenceDir=join(process.cwd(),'.verification-results')
mkdirSync(evidenceDir,{recursive:true})
writeFileSync(join(evidenceDir,'production-public-latest.json'),JSON.stringify({
  testedAt:new Date().toISOString(),
  origin,
  status:failure?'UNVERIFIED':'PUBLIC_HTTP_PASS',
  checks:outputs,
  failure,
  limitations:'Anonymous GET only. No deployment SHA, production user flows, OTP, RLS or RPC verified.'
},null,2)+'\n')
