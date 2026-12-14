/* 把 css/style.css 中小于 12px 的 font-size 统一提升到 12px；大于/等于 12px 不变 */
const fs = require('fs');
const p = 'C:/Users/Admin/WorkBuddy/岳科院教学工作/h3c-sim/css/style.css';
let s = fs.readFileSync(p, 'utf8');
let changed = 0;
s = s.replace(/font-size:\s*(\d+(?:\.\d+)?)px/g, function (m, num) {
  const n = parseFloat(num);
  if (n < 12) { changed++; return 'font-size: 12px'; }
  return m;
});
fs.writeFileSync(p, s, 'utf8');
console.log('style.css font-size bumped:', changed);
