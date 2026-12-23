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
  const response=await fetch(endpoint,{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+value,'X-Build-Action':action},body});
  if(!response.ok||!response.headers.get('Content-Type')?.includes('application/json'))throw Error('Release endpoint returned '+response.status);
  return response.json();
}
let config;
for(let i=0;i<8;i++){
  try{
    config=await send('{}','signer');
    if(Object.hasOwn(config,'store'))break;
    config=undefined;
  }catch(e){if(i===7)throw e;}
  console.log('Waiting for the Pages Function to deploy…');await pause(15000);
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
