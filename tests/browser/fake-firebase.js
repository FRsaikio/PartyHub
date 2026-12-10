// Fausse base Firestore en mémoire, partagée entre les iframes d'une même page de test.
// Sert UNIQUEMENT aux tests locaux (servie à la place de /firebase.js par le serveur de test).
const store = (window.top.__fakeStore ||= { docs: {}, listeners: [] });

export const db = {};
export const getFirestore = () => db;
export const doc = (_db, ...segs) => ({ path: segs.join("/") });
export const serverTimestamp = () => Date.now();
export const increment = n => ({ __inc: n });
export const arrayUnion = (...values) => ({ __union: values });
export const deleteField = () => ({ __delete: true });

const clone = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

function setPath(obj, path, val) {
  const parts = path.split(".");
  let o = obj;
  for (let i = 0; i < parts.length - 1; i++) { o[parts[i]] ??= {}; o = o[parts[i]]; }
  const last = parts[parts.length - 1];
  if (val && typeof val === "object" && val.__delete) { delete o[last]; return; }
  if (val && typeof val === "object" && "__inc" in val) o[last] = (Number(o[last]) || 0) + val.__inc;
  else if (val && typeof val === "object" && "__union" in val) o[last] = [...(o[last] || []), ...val.__union];
  else o[last] = clone(val);
}

const snap = path => ({ exists: () => Boolean(store.docs[path]), data: () => clone(store.docs[path]) });
// Un téléphone (iframe) fermé ne reçoit plus rien : sinon son écouteur, appelé depuis la page qui écrit,
// planterait (localStorage nul dans une iframe retirée) et l'erreur serait attribuée à cette page.
const notify = path => {
  store.listeners = store.listeners.filter(l => !l.win.closed);
  store.listeners.filter(l => l.path === path).forEach(l => setTimeout(() => { if (!l.win.closed) l.cb(snap(path)); }, 5));
};

export async function getDoc(ref) { return snap(ref.path); }
export async function setDoc(ref, data) { store.docs[ref.path] = clone(data); notify(ref.path); }
export async function updateDoc(ref, patch) {
  const d = store.docs[ref.path];
  if (!d) throw new Error("not-found");
  Object.entries(patch).forEach(([k, v]) => setPath(d, k, v));
  notify(ref.path);
}
export async function deleteDoc(ref) { delete store.docs[ref.path]; notify(ref.path); }
export function onSnapshot(ref, cb) {
  const l = { path: ref.path, cb, win: window };
  store.listeners.push(l);
  setTimeout(() => cb(snap(ref.path)), 5);
  return () => { store.listeners = store.listeners.filter(x => x !== l); };
}
export async function runTransaction(_db, fn) {
  const updates = [];
  await fn({ get: async ref => snap(ref.path), update: (ref, patch) => updates.push([ref, patch]), set: (ref, data) => updates.push([ref, null, data]) });
  for (const [ref, patch, data] of updates) { if (patch) await updateDoc(ref, patch); else await setDoc(ref, data); }
}
