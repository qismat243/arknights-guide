// Developer checks must never touch a player's active selection, guides or run cache.
import {mkdtempSync,rmSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const folder=mkdtempSync(join(tmpdir(),'ark-tests-'));
try{
  const tests=readdirSync(join(root,'tests')).filter(f=>f.endsWith('.test.mjs')).map(f=>'tests/'+f);
  const env={...process.env,ARK_HOME:join(folder,'player'),ARK_LIBRARY:join(folder,'guides'),ARK_SHOWCASE:join(folder,'batches')};
  for(const k of ['DEEPSEEK_API_KEY','ARK_MODEL_API_KEY','ARK_MODEL_BASE_URL','ARK_MODEL_NAME','ARK_CLIENT'])delete env[k];
  const child=spawnSync(process.execPath,['--test',...process.argv.slice(2),...tests],{env,cwd:root,stdio:'inherit'});
  if(child.error)throw child.error;
  process.exitCode=child.status??1;
}finally{rmSync(folder,{recursive:true,force:true,maxRetries:3})}
