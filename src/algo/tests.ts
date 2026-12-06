import type { Item } from './types';

/** Tests for "Write it yourself": every example becomes a test run by the exercises harness. Trees and lists are built from arrays. */
const HELPERS = String.raw`
function __bt(a){ if(!a||!a.length||a[0]===null) return null; const r={val:a[0],left:null,right:null}; const q=[r]; let i=1; while(q.length&&i<a.length){ const n=q.shift(); if(i<a.length&&a[i]!==null){ n.left={val:a[i],left:null,right:null}; q.push(n.left);} i++; if(i<a.length&&a[i]!==null){ n.right={val:a[i],left:null,right:null}; q.push(n.right);} i++; } return r; }
function __bl(a){ let h=null; for(let i=a.length-1;i>=0;i--) h={val:a[i],next:h}; return h; }
function __ta(r){ const o=[]; const q=[r]; while(q.length){ const n=q.shift(); o.push(n?n.val:null); if(n){ q.push(n.left,n.right);} } while(o.length&&o[o.length-1]===null) o.pop(); return o; }
function __la(h){ const o=[]; let k=0; for(let n=h;n&&k<10000;n=n.next,k++) o.push(n.val); return o; }
function __out(x){ if(x&&typeof x==='object'&&'val' in x&&('left' in x||'right' in x)) return __ta(x); if(x&&typeof x==='object'&&'val' in x&&'next' in x) return __la(x); return x; }
`;
export function testsFor(item: Item) {
  const norm = item.norm ?? '(x) => x';
  const lines = item.examples.map((ex, k) => {
    const args = ex.args.map((a, j) => {
      const t = item.types?.[j] ?? 'json';
      const j2 = JSON.stringify(a);
      return t === 'tree' ? `__bt(${j2})` : t === 'list' ? `__bl(${j2})` : t === 'lists' ? `${j2}.map(__bl)` : j2;
    });
    return `test(${JSON.stringify(`Example ${k + 1}: solve(${ex.args.map((a) => JSON.stringify(a)).join(', ')})`)}, () => { const __n = (${norm}); eq(__n(__out(solve(${args.join(', ')}))), __n(${JSON.stringify(ex.out)})); });`;
  });
  return `${HELPERS}\n${lines.join('\n')}`;
}
