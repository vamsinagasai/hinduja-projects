// One record in IndexedDB: the files PHP has written and the session cookie.
const act = (mode, work) => new Promise((resolve, reject) => {
  const opening = indexedDB.open('placeshare', 1);
  opening.onupgradeneeded = () => opening.result.createObjectStore('app');
  opening.onerror = () => reject(opening.error);
  opening.onsuccess = () => {
    const db = opening.result;
    const transaction = db.transaction('app', mode);
    const request = work(transaction.objectStore('app'));
    transaction.oncomplete = () => { db.close(); resolve(request.result); };
    transaction.onerror = transaction.onabort = () => { db.close(); reject(transaction.error); };
  };
});

export const load = () => act('readonly', (store) => store.get('state'));
export const save = (state) => act('readwrite', (store) => store.put(state, 'state'));
export const clear = () => act('readwrite', (store) => store.delete('state'));
