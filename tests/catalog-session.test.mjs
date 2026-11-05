import test from "node:test";
import assert from "node:assert/strict";
import { observeCatalogSession } from "../app/core/catalog-session.js";

function fixture(getProfile = async () => ({ rol: "admin", activo: true })) {
    const auth = { currentUser: null }, states = [], reads = [];
    let observer, observerError, redirects = 0, subscriptions = 0, unsubscriptions = 0;
    const session = observeCatalogSession({
        auth,
        subscribe(currentAuth, callback, error) {
            assert.equal(currentAuth, auth);
            observer = callback;
            observerError = error;
            subscriptions++;
            return () => { unsubscriptions++; };
        },
        getProfile(uid) { reads.push(uid); return getProfile(uid); },
        onState: state => states.push(state.status),
        openStore: () => { redirects++; }
    });
    return {
        auth, states, reads, session,
        emit(user) { auth.currentUser = user; return observer(user); },
        error: () => observerError(new Error("Auth unavailable")),
        get redirects() { return redirects; },
        get subscriptions() { return subscriptions; },
        get unsubscriptions() { return unsubscriptions; }
    };
}

for (const rol of ["admin", "cajero"]) {
    test(`waits for persisted auth before routing an active ${rol} to the store`, async () => {
        const f = fixture(async () => ({ rol, activo: true }));
        assert.deepEqual(f.states, ["pending"]);
        assert.equal(f.auth.currentUser, null);
        assert.deepEqual(f.reads, []);
        await f.emit({ uid: "staff" });
        assert.deepEqual(f.states, ["pending", "pending", "redirecting"]);
        assert.deepEqual(f.reads, ["staff"]);
        assert.equal(f.redirects, 1);
    });
}

test("only shows the public catalog after Firebase confirms there is no session", async () => {
    const f = fixture();
    await f.emit(null);
    assert.deepEqual(f.states, ["pending", "public"]);
    assert.equal(f.redirects, 0);
    assert.deepEqual(f.reads, []);
});

for (const profile of [null, { rol: "admin", activo: false }, { rol: "cajero", activo: false }, { rol: "cliente", activo: true }]) {
    test(`does not open the staff store for ${JSON.stringify(profile)}`, async () => {
        const f = fixture(async () => profile);
        await f.emit({ uid: "other" });
        assert.equal(f.states.at(-1), "public");
        assert.equal(f.redirects, 0);
    });
}

test("a profile read failure preserves the saved session and supports retry", async () => {
    let fails = true;
    const f = fixture(async () => {
        if (fails) throw new Error("offline");
        return { rol: "cajero", activo: true };
    });
    await f.emit({ uid: "cashier" });
    assert.equal(f.states.at(-1), "error");
    assert(!f.states.includes("public"));
    assert.equal(f.auth.currentUser.uid, "cashier");
    fails = false;
    f.session.retry();
    assert.equal(f.subscriptions, 2);
    assert.equal(f.unsubscriptions, 1);
    await f.emit(f.auth.currentUser);
    assert.equal(f.redirects, 1);
});

test("retry after an auth error still waits for persistence instead of trusting initial null", async () => {
    const f = fixture();
    f.error();
    assert.equal(f.states.at(-1), "error");
    f.session.retry();
    assert.equal(f.states.at(-1), "pending");
    assert(!f.states.includes("public"));
    await f.emit({ uid: "saved" });
    assert.equal(f.redirects, 1);
});

test("a delayed profile cannot redirect after logout or account change", async () => {
    let resolveOld;
    const f = fixture(uid => uid === "old" ? new Promise(resolve => { resolveOld = resolve; }) : Promise.resolve({ rol: "cajero", activo: true }));
    const pending = f.emit({ uid: "old" });
    await f.emit(null);
    resolveOld({ rol: "admin", activo: true });
    await pending;
    assert.equal(f.states.at(-1), "public");
    assert.equal(f.redirects, 0);
    await f.emit({ uid: "new" });
    assert.equal(f.redirects, 1);
    assert.equal(f.auth.currentUser.uid, "new");
});

test("stopping the observer ignores in-flight profiles and further retries", async () => {
    let resolve;
    const f = fixture(() => new Promise(done => { resolve = done; }));
    const pending = f.emit({ uid: "staff" });
    f.session.stop();
    resolve({ rol: "admin", activo: true });
    await pending;
    f.session.retry();
    assert.equal(f.redirects, 0);
    assert.equal(f.subscriptions, 1);
    assert.equal(f.unsubscriptions, 1);
});
