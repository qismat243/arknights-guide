// The caller supplies the same local image files and card coordinates that
// were used to read the roster. No calls to the model, game, or network.
import {readFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {readBox} from '../crew/store.mjs';
import {saveSheets} from '../crew/portraits.mjs';
import {ensure} from '../catalog/source.mjs';
const input=process.argv[2];
if(!input||!process.argv.includes('--apply')){
  console.log('Usage: node scripts/attach-sheets.mjs your-manifest.json --apply');
  console.log('See docs/PLAYER.md. Use only private paths outside the Git repository.');
  process.exitCode=1;
}else{
  const p=readBox(),file=resolve(input);
  const {revision,sheets}=JSON.parse(readFileSync(file,'utf8'));
  ensure(revision===p.revision,'当前档案已变更，请重新确认截图名单');
  ensure(Array.isArray(sheets),'缺少截图列表');
  const data=sheets.map(({path,regions})=>({path:resolve(dirname(file),path),regions}));
  console.log('本机映射干员',saveSheets(p,data));
}
