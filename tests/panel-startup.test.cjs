const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
const tick = () => new Promise(resolve => setImmediate(resolve));

async function harness({ profile = { rol: 'admin', activo: true, nombre: 'Samuel' }, profileLoader, slowSettings = false, failModule = false } = {}) {
    const events = [], elements = new Map(), auth = { currentUser: null };
    let observer, profileReads = 0, initializations = 0, settingsCalls = 0, signedOut = 0;
    let fails = failModule;
    const element = id => {
        if (!elements.has(id)) elements.set(id, {
            id, dataset: {}, hidden: false, inert: id.endsWith('Section'), textContent: '', attrs: {}, handlers: {},
            addEventListener(name, callback) { this.handlers[name] = callback; },
            setAttribute(name, value) { this.attrs[name] = value; },
            querySelector() { return element(id + '-span'); },
            replaceChildren() { events.push('mount:' + id); }
        });
        return elements.get(id);
    };
    const document = {
        body: { dataset: { panelSession: 'pending' } },
        head: { append(link) { events.push('preload:' + link.href); } },
        getElementById: element,
        querySelectorAll: () => [...elements.values()].filter(e => e.id.endsWith('Section')),
        addEventListener(name, callback) { element('document').handlers[name] = callback; },
        dispatchEvent() {},
        createElement(name) { return name === 'template' ? { content: { querySelector: () => ({}) } } : {}; }
    };
    const location = { href: 'https://sxmy.test/admin.html#tienda', hash: '#tienda', replace(url) { this.replaced = url; }, reload() { this.reloaded = true; } };
    const context = vm.createContext({ document, location, URL, Map, Set, Promise, Error, String, console: { error() {}, warn() {} }, CustomEvent: class {}, window: { addEventListener() {} },
        fetch: async url => { events.push('fetch:' + url); return { ok: true, text: async () => '<section></section>' }; }
    });
    const modules = new Map();
    function synthetic(key, exports) {
        const result = new vm.SyntheticModule(Object.keys(exports), function () { for (const [name, value] of Object.entries(exports)) this.setExport(name, value); }, { context });
        modules.set(key, result); return result;
    }
    synthetic('firebase-config', { auth });
    synthetic('firebase-auth', {
        onAuthStateChanged(a, cb) { observer = cb; },
        async signOut() { signedOut++; auth.currentUser = null; observer(null); }
    });
    synthetic('user-service', { getUserProfile(uid) { profileReads++; events.push('profile:' + uid); return profileLoader ? profileLoader(uid) : Promise.resolve(profile); } });
    synthetic('navigation', { navigationReady() {}, setNavigationUser(user, p) { events.push('navigation:' + (p?.rol || 'none')); } });
    synthetic('settings', { initializeSettings() { settingsCalls++; events.push('settings'); if (slowSettings) return new Promise(() => {}); } });
    synthetic('routes', { resolveModule: () => location.hash.slice(1), loginDestination: () => 'https://sxmy.test/index.html?next=%2Fadmin.html%23tienda' });
    synthetic('cache', { dataVersion: () => '0', dataExpired: () => false });
    const controller = synthetic('controller', {
        async initialize(session) { initializations++; events.push('initialize:' + session.user.uid); if (fails) { fails = false; throw new Error('Read failed'); } },
        async refresh() { events.push('refresh'); }
    });
    const layout = synthetic('layout', {});
    const source = fs.readFileSync(path.resolve(__dirname, '../app/core/panel-app.js'), 'utf8');
    const app = new vm.SourceTextModule(source, { context, initializeImportMeta(meta) { meta.url = 'https://sxmy.test/app/core/panel-app.js'; },
        async importModuleDynamically(url) {
            const result = url.includes('/layout.js') ? layout : controller;
            if (result.status === 'unlinked') await result.link(() => {});
            if (result.status !== 'evaluated') await result.evaluate();
            return result;
        }
    });
    await app.link(specifier => modules.get(specifier.includes('firebase-config') ? 'firebase-config' : specifier.includes('firebase-auth') ? 'firebase-auth' : specifier.includes('user-service') ? 'user-service' : specifier.includes('navigation') ? 'navigation' : specifier.includes('configuracion') ? 'settings' : specifier.includes('routes') ? 'routes' : 'cache'));
    await app.evaluate();
    return { auth, events, elements, document, location,
        emit(user) { auth.currentUser = user; return observer(user); },
        retry: () => element('retryModule').handlers.click(),
        get profileReads() { return profileReads; },
        get initializations() { return initializations; },
        get settingsCalls() { return settingsCalls; },
        get signedOut() { return signedOut; }
    };
}

test('prepares static files during auth restoration without private data reads or staff actions', async () => {
    const h = await harness();
    assert(h.events.some(e => e.startsWith('fetch:')));
    assert(h.events.some(e => e.startsWith('preload:')));
    assert.equal(h.profileReads, 0);
    assert.equal(h.initializations, 0);
    assert.equal(h.document.body.dataset.panelSession, 'pending');
});

for (const rol of ['admin', 'cajero']) {
    test(`an active ${rol} validates once and opens the store without waiting for settings`, async () => {
        const wait = deferred();
        const h = await harness({ profileLoader: () => wait.promise, slowSettings: true });
        const first = h.emit({ uid: 'staff' });
        const repeated = h.emit({ uid: 'staff' });
        assert.equal(h.profileReads, 1);
        assert.equal(h.initializations, 0);
        wait.resolve({ rol, activo: true });
        await Promise.all([first, repeated]);
        assert.equal(h.initializations, 1);
        assert.equal(h.settingsCalls, 1);
        assert.equal(h.document.body.dataset.panelSession, 'ready');
        assert.equal(h.elements.get('tiendaSection').inert, false);
        assert.equal(h.elements.get('panelSkeleton').hidden, true);
        await h.emit({ uid: 'staff' });
        assert.equal(h.profileReads, 1);
    });
}

for (const [profile, reason] of [[null, 'profile'], [{ rol: 'admin', activo: false }, 'inactive'], [{ rol: 'cliente', activo: true }, 'role']]) {
    test(`rejects ${reason} before reading module data`, async () => {
        const h = await harness({ profile });
        await h.emit({ uid: 'blocked' });
        assert.equal(h.signedOut, 1);
        assert.equal(h.initializations, 0);
        assert.equal(h.settingsCalls, 0);
        assert.equal(h.document.body.dataset.panelSession, 'pending');
        assert.equal(new URL(h.location.replaced).searchParams.get('reason'), reason);
    });
}

test('a failed profile read stays locked, preserves auth and can retry', async () => {
    let failed = true;
    const h = await harness({ profileLoader: async () => { if (failed) throw new Error('offline'); return { rol: 'cajero', activo: true }; } });
    await h.emit({ uid: 'staff' });
    assert.equal(h.initializations, 0);
    assert.equal(h.document.body.dataset.panelSession, 'pending');
    assert.equal(h.auth.currentUser.uid, 'staff');
    assert.equal(h.elements.get('retryModule').hidden, false);
    failed = false;
    await h.retry();
    assert.equal(h.initializations, 1);
});

test('logout while a profile is pending prevents late module initialization', async () => {
    const wait = deferred(), h = await harness({ profileLoader: () => wait.promise });
    const pending = h.emit({ uid: 'old' });
    h.emit(null);
    wait.resolve({ rol: 'admin', activo: true });
    await pending;
    assert.equal(h.initializations, 0);
    assert.equal(h.settingsCalls, 0);
    assert.equal(h.document.body.dataset.panelSession, 'pending');
});

test('module data failures retry initialization, not an incompletely initialized controller', async () => {
    const h = await harness({ failModule: true });
    await h.emit({ uid: 'staff' });
    assert.equal(h.elements.get('retryModule').hidden, false);
    await h.retry();
    assert.equal(h.initializations, 2);
    assert(!h.events.includes('refresh'));
    assert.equal(h.profileReads, 1);
});
