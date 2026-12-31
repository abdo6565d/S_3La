/** Code line numbers stay fixed to their lines while scrolling. */
import fs from 'node:fs';
let passed=0,failed=0; const check=(n,c)=>{c?(passed++,console.log(' PASS '+n)):(failed++,console.log(' FAIL '+n))};
const editor=fs.readFileSync(new URL('../src/components/circuit-workspace/RightSidebar.tsx',import.meta.url),'utf8');
const library=fs.readFileSync(new URL('../src/components/circuit-workspace/ArduinoLibraryManagerModal.tsx',import.meta.url),'utf8');
for (const [name,src] of [['editor',editor],['library preview',library]]) {
  check(name+' gutter scroll syncs with code scroll',src.includes('lineNumbersRef.current.scrollTop = e.currentTarget.scrollTop'));
  check(name+' each number has fixed 20px row matching leading-5 code',src.includes('className="h-5 leading-5"'));
  check(name+' gutter top/bottom padding matches code p-3',src.includes('pr-2 py-3'));
}
check('editor disables soft wrap so one number always equals one visual line',editor.includes('wrap="off"'));
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed?1:0);
