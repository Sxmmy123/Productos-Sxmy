const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
async function harness(stock = 10) {
  const state = { stock, exists: true, writes: 0 }; let queue = Promise.resolve();
  const context = vm.createContext({ console });
  const sdk = { collection() {}, doc: (_, collection, id) => id, getDocs() {}, deleteDoc() {}, setDoc() {}, updateDoc() {}, serverTimestamp: () => 'server', runTransaction: (_, callback) => {
    const run = queue.then(async () => { let patch; const result = await callback({ get: async () => ({ exists: () => state.exists, data: () => ({ stock: state.stock }) }), update: (_, value) => { patch = value; } }); if (patch) { state.stock = patch.stock; state.writes++; } return result; }); queue = run.catch(() => {}); return run;
  } };
  const synthetic = exports => new vm.SyntheticModule(Object.keys(exports), function() { for (const [key, value] of Object.entries(exports)) this.setExport(key,value); }, { context });
  const module = new vm.SourceTextModule(fs.readFileSync(path.resolve(__dirname,'../app/shared/services/product-service.js'),'utf8'), { context });
  await module.link(specifier => synthetic(specifier.includes('firebase-config') ? { db: {} } : sdk)); await module.evaluate();
  return { state, adjust: module.namespace.adjustProductStock };
}
test('bulk stock adjustment reads the current transaction value, not the product grid snapshot', async () => {
  const { state, adjust } = await harness(10); state.stock = 8;
  await adjust('motor',3); assert.equal(state.stock,11);
  await Promise.all([adjust('motor',2), adjust('motor',-4)]); assert.equal(state.stock,9);
});
test('free stock stays free and negative or fractional adjustments never commit', async () => {
  const free = await harness(''); assert.equal(await free.adjust('motor',5),false); assert.equal(free.state.stock,'');
  const h = await harness(2); await assert.rejects(h.adjust('motor',-3), /Stock insuficiente/); assert.equal(h.state.writes,0);
  await assert.rejects(h.adjust('motor',.5), /no valido/); assert.equal(h.state.stock,2);
});
test('deleted products cannot be recreated by a stock adjustment', async () => {
  const h = await harness(); h.state.exists = false; await assert.rejects(h.adjust('motor',1), /ya no existe/); assert.equal(h.state.writes,0);
});
