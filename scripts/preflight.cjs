// Run from repository root before committing: node scripts/preflight.cjs
const {execFileSync}=require('node:child_process');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'macro-preflight-'));
try {
  for(const args of [['scripts/check-release.cjs'],['scripts/audit-menu.cjs',path.join(dir,'audit.json')],['scripts/audit_menu.cjs']])execFileSync(process.execPath,args,{stdio:'inherit'});
} finally {fs.rmSync(dir,{recursive:true,force:true});}
