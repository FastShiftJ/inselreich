import fs from 'node:fs'; import vm from 'node:vm';
export function load(files) { for (const f of files) vm.runInThisContext(fs.readFileSync(new URL('../js/' + f, import.meta.url), 'utf8'), { filename: f }); return globalThis.IR; }
