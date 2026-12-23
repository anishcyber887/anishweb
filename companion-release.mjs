// Only the main-branch release job can read or update the private signing store.
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {randomBytes,createHash} from 'node:crypto';
import {setTimeout as pause} from 'node:timers/promises';
const [tools,temp]=process.argv.slice(2);
const endpoint='https://anishcyberlab.pages.dev/api?control=build';
const auth=new URL(process.env.ACTIONS_ID_TOKEN_REQUEST_URL);
auth.searchParams.set('audience',endpoint);
async function send(body,action){
  const id=await fetch(auth,{headers:{Authorization:'Bearer '+process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN},redirect:'error'});
  if(!id.ok)throw Error('Could not authenticate the release job.');
  const {value}=await id.json();
  // Compare only non-secret policy labels. Never log credentials or token values.
  const jwt=JSON.parse(Buffer.from(value.split('.')[1],'base64url'));
  const expected={iss:'https://token.actions.githubusercontent.com',aud:endpoint,
    repository:process.env.GITHUB_REPOSITORY,repository_owner:process.env.GITHUB_REPOSITORY_OWNER,
    ref:'refs/heads/main',workflow_ref:process.env.GITHUB_WORKFLOW_REF,runner_environment:'github-hosted',
    event_name:process.env.GITHUB_EVENT_NAME,sha:process.env.GITHUB_SHA};
  const mismatch=Object.keys(expected).filter(k=>expected[k]!==jwt[k]);
  if(jwt.job_workflow_ref&&jwt.job_workflow_ref!==expected.workflow_ref)mismatch.push('job_workflow_ref');
  const now=Date.now()/1000;
  if(!(jwt.exp>now&&jwt.iat>now-600&&jwt.nbf<=now+15))mismatch.push('clock');
  if(mismatch.length)throw Error('Release identity check failed at '+mismatch.join(', '));
  const response=await fetch(endpoint,{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+value,'X-Build-Action':action},body});
  if(!response.ok||!response.headers.get('Content-Type')?.includes('application/json')){
    const stage=response.headers.get('X-Release-Stage')||'';
    const kind=response.headers.get('Content-Type')?.includes('application/json')?'function':'edge';
    throw Error('Release endpoint returned '+response.status+' ('+kind+') '+(/^[a-z0-9-]{1,28}$/.test(stage)?stage:''));
  }
  return response.json();
}
let config;
for(let i=0;i<5;i++){
  try{
    config=await send('{}','signer');
    if(Object.hasOwn(config,'store'))break;
    config=undefined;
  }catch(e){if(i===4||e.message.startsWith('Release identity'))throw e;console.log('Release check',e.message.startsWith('Release endpoint')?e.message:'unavailable');}
  console.log('Waiting for the Pages Function to deploy…');await pause(8000);
}
if(!config)throw Error('Release endpoint unavailable.');
const {store}=config,path=temp+'/signing.p12',apk=temp+'/Anish-Control.apk';
const pass=store?.pass||randomBytes(32).toString('hex');
const env={...process.env,KEY_PASS:pass};
delete env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
const run=(name,args)=>execFileSync(name,args,{env,encoding:'utf8'});
if(store)writeFileSync(path,Buffer.from(store.data,'base64'),{mode:0o600});
else run('keytool',['-genkeypair','-alias','release','-keystore',path,'-storetype','PKCS12','-storepass:env','KEY_PASS','-keypass:env','KEY_PASS','-keyalg','RSA','-keysize','3072','-validity','10000','-dname','CN=Anish CyberLab']);
run(tools+'/apksigner',['sign','--ks',path,'--ks-key-alias','release','--ks-pass','env:KEY_PASS','--out',apk,temp+'/aligned.apk']);
const report=run(tools+'/apksigner',['verify','--verbose','--print-certs',apk]);
const cert=report.match(/certificate SHA-256 digest: ([\da-f]{64})/i)?.[1].toLowerCase();
if(!cert||store&&store.cert!==cert)throw Error('Unexpected signing identity.');
const bytes=readFileSync(apk),sha256=createHash('sha256').update(bytes).digest('hex');
const data=new FormData();
data.append('apk',new Blob([bytes]),'Anish-Control.apk');data.append('cert',cert);
if(!store){data.append('store',readFileSync(path).toString('base64'));data.append('pass',pass);}
const published=await send(data,'publish');
if(published.sha256!==sha256)throw Error('Upload checksum mismatch.');
console.log('Verified and stored the APK in the gated download area. SHA-256 '+sha256);
for(let attempt=1;attempt<=8;attempt++){
  try{
    const stored=await send('{}','verify');
    if(stored.sha256===sha256)break;
  }catch{}
  if(attempt===8)throw Error('Stored APK could not be verified.');
  await pause(10000);
}
console.log('Cloudflare read-back verified against the signed APK.');
