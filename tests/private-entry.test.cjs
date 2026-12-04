const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const project = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(project, file), 'utf8');

async function login({ storageFails = false, authError = '', deferredSignIn = null, reason = '' } = {}) {
    const elements = new Map(), imports = [], saved = new Map(), redirects = [], calls = [];
    let observer, observerError;
    const element = id => {
        if (!elements.has(id)) elements.set(id, {
            value: '', checked: true, type: id === 'password' ? 'password' : '', attrs: {}, handlers: {}, hidden: false, disabled: false,
            classList: { toggle() {} },
            addEventListener(type, callback) { this.handlers[type] = callback; },
            setAttribute(name, value) { this.attrs[name] = value; },
            querySelector() { return element('submit'); }, focus() { this.focused = true; }
        });
        return elements.get(id);
    };
    const document = { getElementById: element, body: { dataset: {} } };
    const location = { search: reason ? '?reason=' + reason : '', replace: url => redirects.push(url), reload() { calls.push('reload'); } };
    const auth = { currentUser: null };
    const localStorage = {
        getItem(key) { if (storageFails) throw new Error('Blocked'); return saved.get(key) ?? null; },
        setItem(key, value) { if (storageFails) throw new Error('Blocked'); saved.set(key, value); }
    };
    const context = vm.createContext({ document, location, localStorage, URLSearchParams, Object, console: { error() {} }, window: { location } });
    function synthetic(exports) { return new vm.SyntheticModule(Object.keys(exports), function () { for (const [name, value] of Object.entries(exports)) this.setExport(name, value); }, { context }); }
    const app = synthetic({ auth });
    const sdk = synthetic({
        browserLocalPersistence: 'local', browserSessionPersistence: 'session',
        onAuthStateChanged(a, callback, error) { observer = callback; observerError = error; },
        async setPersistence(a, value) { calls.push('persistence:' + value); },
        async signInWithEmailAndPassword(a, email, password) {
            calls.push('sign-in:' + email);
            if (deferredSignIn) await deferredSignIn;
            if (authError) throw Object.assign(new Error('Authentication failed'), { code: authError });
            a.currentUser = { uid: 'staff' }; observer(a.currentUser);
            return { user: a.currentUser };
        }
    });
    const theme = synthetic({ setupThemeToggle() {} }), routes = synthetic({ authenticatedDestination: () => 'https://sxmy.test/admin.html#tienda' });
    const module = new vm.SourceTextModule(read('app/modules/login/controller.js'), { context });
    await module.link(specifier => {
        imports.push(specifier);
        if (specifier.includes('firebase-app.js')) return app;
        if (specifier.includes('firebase-auth.js')) return sdk;
        if (specifier.includes('/theme/')) return theme;
        if (specifier.includes('routes.js')) return routes;
        throw new Error('Unexpected startup dependency: ' + specifier);
    });
    await module.evaluate();
    return {
        elements, document, calls, redirects, imports, saved,
        emit(user) { auth.currentUser = user; observer(user); },
        error: () => observerError(new Error('Network')),
        submit() { return element('loginForm').handlers.submit({ preventDefault() {} }); }
    };
}

test('homepage is the login and loads no visitor catalog or Firestore entry point', () => {
    const html = read('index.html');
    assert(html.includes('id="loginForm"'));
    assert(html.includes('data-login-state="checking"'));
    assert(html.includes('autocomplete="username"'));
    assert(!/modules\/catalogo|product-grid|store\.css|data-catalog-session/.test(html));
    const worker = read('service-worker.js');
    assert(!/modules\/catalogo|catalog-session/.test(worker));
});

test('waits for Firebase before exposing the form and reads no profile or products', async () => {
    const h = await login();
    assert.equal(h.document.body.dataset.loginState, 'checking');
    assert.equal(h.elements.get('loginForm').inert, true);
    await h.submit();
    assert.equal(h.calls.length, 0);
    h.emit(null);
    assert.equal(h.document.body.dataset.loginState, 'ready');
    assert.equal(h.elements.get('loginForm').inert, false);
    assert.equal(h.elements.get('sessionProgress').hidden, true);
    assert(!h.imports.some(s => /firestore|user-service|product-service/.test(s)));
});

test('saved sessions skip the form and redirect once to the internal store', async () => {
    const h = await login();
    h.emit({ uid: 'staff' }); h.emit({ uid: 'staff' });
    assert.equal(h.document.body.dataset.loginState, 'redirecting');
    assert.equal(h.elements.get('loginForm').inert, true);
    assert.equal(h.redirects.length, 1);
    assert(h.redirects[0].endsWith('#tienda'));
});

for (const remember of [true, false]) {
    test(`login honors remember=${remember} and guards duplicate observer redirects`, async () => {
        const h = await login(); h.emit(null);
        h.elements.get('email').value = ' ana@example.test ';
        h.elements.get('password').value = 'test-password';
        h.elements.get('rememberSession').checked = remember;
        await h.submit();
        assert.deepEqual(h.calls, ['persistence:' + (remember ? 'local' : 'session'), 'sign-in:ana@example.test']);
        assert.equal(h.saved.get('sxmy-remember-session'), String(remember));
        assert.equal(h.redirects.length, 1);
    });
}

test('duplicate submissions cannot send a second authentication request', async () => {
    let release;
    const h = await login({ deferredSignIn: new Promise(resolve => { release = resolve; }) });
    h.emit(null);
    const pending = h.submit();
    await h.submit();
    assert.equal(h.elements.get('submit').disabled, true);
    release(); await pending;
    assert.equal(h.calls.filter(c => c.startsWith('sign-in:')).length, 1);
});

test('blocked optional preference storage does not prevent login', async () => {
    const h = await login({ storageFails: true }); h.emit(null);
    await h.submit();
    assert.equal(h.redirects.length, 1);
});

for (const code of ['auth/network-request-failed', 'auth/too-many-requests', 'auth/invalid-credential']) {
    test(`authentication error ${code} is readable and leaves the form usable`, async () => {
        const h = await login({ authError: code }); h.emit(null);
        await h.submit();
        assert.equal(h.redirects.length, 0);
        assert.equal(h.document.body.dataset.loginState, 'ready');
        assert.equal(h.elements.get('submit').disabled, false);
        assert(h.elements.get('statusBox').textContent.length > 20);
    });
}

test('restore failures offer retry and do not pretend the account is a visitor', async () => {
    const h = await login(); h.error();
    assert.equal(h.document.body.dataset.loginState, 'error');
    assert.equal(h.elements.get('sessionRetry').hidden, false);
    h.elements.get('sessionRetry').handlers.click();
    assert(h.calls.includes('reload'));
});

test('password visibility and denied-access feedback are preserved', async () => {
    const h = await login({ reason: 'inactive' }); h.emit(null);
    h.elements.get('togglePassword').handlers.click();
    assert.equal(h.elements.get('password').type, 'text');
    h.elements.get('togglePassword').handlers.click();
    assert.equal(h.elements.get('password').type, 'password');
    assert(h.elements.get('statusBox').textContent.includes('desactivado'));
});

async function routes(search = '', pathname = 'index.html') {
    const location = { href: 'https://sxmy.test/store/' + pathname + search, search, pathname: '/store/' + pathname, hash: '' };
    const context = vm.createContext({ URL, URLSearchParams, Object, location });
    const module = new vm.SourceTextModule(read('app/core/routes.js'), { context, initializeImportMeta(meta) { meta.url = 'https://sxmy.test/store/app/core/routes.js'; } });
    await module.link(() => {}); await module.evaluate();
    return module.namespace;
}

test('default login opens Tienda; safe deep links and cashier restrictions remain intact', async () => {
    assert.equal((await routes()).authenticatedDestination(), 'https://sxmy.test/store/admin.html#tienda');
    const history = await routes('?next=' + encodeURIComponent('/store/admin.html#historial'));
    assert(history.authenticatedDestination().endsWith('#historial'));
    const cashiers = await routes('?next=' + encodeURIComponent('/store/admin.html#cajeros'));
    assert(cashiers.authenticatedDestination({ rol: 'cajero' }).endsWith('#productos'));
    const loginUrl = new URL((await routes('', 'admin.html')).loginDestination());
    assert.equal(loginUrl.pathname, '/store/index.html');
});

for (const destination of ['https://evil.test/admin.html#tienda', 'javascript:alert(1)', '/store/index.html', '/store/missing.html']) {
    test(`invalid return address cannot redirect outside the internal routes: ${destination}`, async () => {
        const r = await routes('?next=' + encodeURIComponent(destination));
        assert.equal(r.authenticatedDestination(), 'https://sxmy.test/store/admin.html#tienda');
    });
}

test('legacy login URLs preserve the return route and denied-access reason without loading another Firebase instance', () => {
    const html = read('login.html'), script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
    const location = { href: 'https://sxmy.test/store/login.html?next=%2Fstore%2Fadmin.html%23historial&reason=inactive', search: '?next=%2Fstore%2Fadmin.html%23historial&reason=inactive', hash: '', replace(value) { this.destination = value; } };
    vm.runInNewContext(script, { URL, location });
    const result = new URL(location.destination);
    assert.equal(result.pathname, '/store/index.html');
    assert.equal(result.searchParams.get('reason'), 'inactive');
    assert.equal(result.searchParams.get('next'), '/store/admin.html#historial');
    assert(!html.includes('firebase'));
});
