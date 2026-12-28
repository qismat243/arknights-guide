// Compatibility entry. All downloads now go through the versioned CN catalog.
import {syncRemote} from '../catalog/sync.mjs';
const args=process.argv.slice(2);
if(args.some(k=>!['--check','--dry-run','--archive'].includes(k)))throw Error('使用 npm run sync 或 npm run check:data');
console.log(JSON.stringify(await syncRemote({check:args.includes('--check'),dryRun:args.includes('--dry-run'),forceArchive:args.includes('--archive')}),null,2));
