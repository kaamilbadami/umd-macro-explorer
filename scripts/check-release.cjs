// Run from the repository root: node scripts/check-release.cjs [--compare BASE HEAD]
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const version=html=>html.match(/<script\b[^>]*\bsrc="\.\/explorer\.js\?v=(app\d+)"/)?.[1];
const html=fs.readFileSync('docs/index.html','utf8');
assert(version(html),'Missing versioned explorer.js script tag');
assert(html.includes('searchParams.get(\'v\')'),'Update checker must derive version from script URL');
for(const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)){
  if(!/\bsrc=/.test(match[1]))new vm.Script(match[2],{filename:'docs/index.html inline script'});
}
execFileSync(process.execPath,['--check','docs/explorer.js'],{stdio:'inherit'});
if(process.argv[2]==='--compare'){
  const [base,head]=process.argv.slice(3);
  assert(base&&head,'Expected base and head revisions');
  if(!/^0+$/.test(base)){
    const changed=execFileSync('git',['diff','--name-only',base,head],{encoding:'utf8'}).split(/\r?\n/);
    if(changed.includes('docs/explorer.js')){
      const before=execFileSync('git',['show',base+':docs/index.html'],{encoding:'utf8'});
      const after=execFileSync('git',['show',head+':docs/index.html'],{encoding:'utf8'});
      assert(changed.includes('docs/index.html')&&version(before)&&version(after)&&Number(version(after).slice(3))>Number(version(before).slice(3)),'Explorer code changes require a version increase in the same change set');
    }
  }
}
console.log('Release validation passed.');
