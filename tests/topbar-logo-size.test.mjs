// The Steamivora logo must read big and clear in the top bar, especially
// full screen: the bar grows to h-20 and the logo to 74x150 on xl screens.
import assert from 'node:assert';
import fs from 'node:fs';

const topBar = fs.readFileSync(
  new URL('../src/components/circuit-workspace/TopNavBar.tsx', import.meta.url), 'utf8');

assert.match(topBar, /h-16 xl:h-\[88px\]/);
assert.match(topBar, /xl:h-\[80px\] xl:w-\[162px\] xl:min-w-\[162px\]/);
assert.doesNotMatch(topBar, /h-\[56px\] w-\[113px\]/);

console.log('topbar-logo-size: ok');
