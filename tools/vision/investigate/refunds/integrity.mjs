import { strict as assert } from 'node:assert'
import { mkdtempSync, cpSync, appendFileSync, writeFileSync, readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import {fileURLToPath} from 'node:url'
const root = fileURLToPath(new URL('.',import.meta.url))
const tmp = mkdtempSync(join(process.cwd(),'.tmp' + '-replay-'))
try {
 for (const name of ['legacy','replay.mjs','score.mjs','groups.json','capture.mjs','index.json','round2']) cpSync(join(root,name),join(tmp,name),{recursive:true})
 const run=()=>spawnSync(process.execPath,['--import','tsx',join(tmp,'replay.mjs'),'--round2'],{encoding:'utf8'})
 const clean=run()
 assert.equal(clean.status,0,clean.stderr)
 for(const [path,change] of [['legacy/lens/refund/reconcile.ts','\n// changed\n'],['round2/saved/eval/017.json',' ']]){
  const target=join(tmp,path)
  const bytes=readFileSync(target)
  appendFileSync(target,change)
  const broken=run()
  assert.notEqual(broken.status,0)
  assert.match(broken.stderr,/AssertionError/)
  assert(broken.stderr.includes(path.split('legacy/lens/').pop().replace('round2/','')),broken.stderr)
  writeFileSync(target,bytes)
 }
 console.log('Original replay passed. Altered snapshot and capture both rejected.')
} finally {
 const {rmSync}=await import('node:fs')
 // Only the fresh temporary directory just allocated by mkdtemp.
 if(tmp.startsWith(join(process.cwd(),'.tmp-replay-')))rmSync(tmp,{recursive:true})
}
