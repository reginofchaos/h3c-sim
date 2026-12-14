/* 提取 app.js 中 SCENARIOS 数组的精简结构，便于逐场景重写 */
const fs = require('fs');
const src = fs.readFileSync('C:/Users/Admin/WorkBuddy/岳科院教学工作/h3c-sim/js/ui/app.js', 'utf8');
const start = src.indexOf('var SCENARIOS = [');
if (start < 0) throw new Error('SCENARIOS not found');
let i = src.indexOf('[', start), depth = 0, quote = null, esc = false, end = -1;
for (; i < src.length; i++) {
  const ch = src[i];
  if (quote) {
    if (esc) { esc = false; continue; }
    if (ch === '\\') { esc = true; continue; }
    if (ch === quote) quote = null;
    continue;
  }
  if (ch === "'" || ch === '"' || ch === '`') { quote = ch; continue; }
  if (ch === '[') depth++;
  else if (ch === ']') { depth--; if (depth === 0) { end = i + 1; break; } }
}
const arrText = src.slice(src.indexOf('[', start), end);
const scenarios = new Function('return ' + arrText)();
const out = scenarios.map(s => ({
  id: s.id,
  name: s.name,
  devices: (s.devices || []).map(d => d.name + '(' + d.model + ')'),
  links: s.links || [],
  steps: s.steps || [],
  config: s.config || []
}));
fs.writeFileSync('C:/Users/Admin/WorkBuddy/岳科院教学工作/h3c-sim/tools/scenarios_extract.json', JSON.stringify(out, null, 2), 'utf8');
console.log('scenarios', out.length, 'written');
