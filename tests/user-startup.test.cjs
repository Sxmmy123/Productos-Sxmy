const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

async function harness(profile) {
    const imports = [], calls = [], context = vm.createContext({ Error, String, Object, console });
    function synthetic(exports) {
        return new vm.SyntheticModule(Object.keys(exports), function () { for (const [name, value] of Object.entries(exports)) this.setExport(name, value); }, { context });
    }
    const sdk = synthetic({
        app: {}, db: {}, firebaseConfig: {}, initializeApp: () => ({}), getAuth: () => ({}), signOut: async () => {}, createUserWithEmailAndPassword: async () => ({}),
        collection: () => ({}), doc: () => ({}), serverTimestamp: () => 'now', setDoc: async () => {},
        updateDoc: async (_, data) => calls.push({ type: 'firestore', data }),
        getDoc: async () => ({ exists: () => profile !== null, id: 'staff', data: () => profile }), getDocs: async () => ({ docs: [] })
    });
    const functions = synthetic({ getFunctions: () => ({}), httpsCallable: (_, name) => async data => calls.push({ type: name, data }) });
    const source = fs.readFileSync(path.resolve(__dirname, '../app/shared/services/user-service.js'), 'utf8');
    const module = new vm.SourceTextModule(source, { context,
        async importModuleDynamically(specifier) {
            imports.push(specifier);
            if (functions.status === 'unlinked') await functions.link(() => {});
            await functions.evaluate();
            return functions;
        }
    });
    await module.link(specifier => { imports.push(specifier); return sdk; });
    await module.evaluate();
    return { service: module.namespace, imports, calls };
}

test('reading a profile never downloads the cashier Cloud Functions SDK', async () => {
    const h = await harness({ nombre: 'Ana', rol: 'cajero', activo: true });
    const profile = await h.service.getUserProfile('staff');
    assert.equal(profile.nombre, 'Ana');
    assert.equal(profile.activo, true);
    assert(!h.imports.some(s => s.includes('firebase-functions')));
});

for (const profile of [{ rol: 'admin' }, { activo: true }, { rol: 'cliente', activo: true }, {}]) {
    test(`incomplete profiles never gain staff access by normalization: ${JSON.stringify(profile)}`, async () => {
        const h = await harness(profile), result = await h.service.getUserProfile('staff');
        assert(!(result.activo === true && ['admin', 'cajero'].includes(result.rol)));
    });
}

test('missing profiles remain missing instead of receiving a default role', async () => {
    const h = await harness(null);
    assert.equal(await h.service.getUserProfile('staff'), null);
});

test('editing a cashier name does not load Functions; editing email loads it on demand', async () => {
    const h = await harness({ rol: 'admin', activo: true });
    await h.service.updateCashierProfile('cashier', { nombre: 'Ana', email: 'ana@example.test', expectedEmail: 'ana@example.test' });
    assert(!h.imports.some(s => s.includes('firebase-functions')));
    assert.equal(h.calls[0].type, 'firestore');
    await h.service.updateCashierProfile('cashier', { nombre: 'Ana', email: 'new@example.test', expectedEmail: 'ana@example.test' });
    assert.equal(h.imports.filter(s => s.includes('firebase-functions')).length, 1);
    assert.equal(h.calls[1].type, 'updateCashier');
    assert.equal(h.calls[1].data.email, 'new@example.test');
});
