/* HAVARIX – úložiště půjčovny.
   TESTOVACÍ REŽIM: data a poptávky se ukládají jen v tomto prohlížeči (localStorage).
   V kroku 3 se stejné funkce napojí na server (sdílená data pro web i administraci). */
window.HavarixStore = (() => {
  const DATA_KEY = 'havarix-rental-v1', INQ_KEY = 'havarix-poptavky-v1';
  const clone = o => JSON.parse(JSON.stringify(o));
  const read = (k, fallback) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };

  function get() {
    const d = read(DATA_KEY, null);
    const def = window.HAVARIX_RENTAL_DEFAULT;
    if (d && d.version >= 2 && d.version < def.version) {
      /* uložené úpravy zůstanou, jen se doplní nově přidané položky */
      clone(def.items).forEach(i => { if ((i.added || 0) > d.version && !d.items.some(x => x.id === i.id)) d.items.push(i); });
      d.version = def.version; write(DATA_KEY, d);
    }
    return d && d.version === def.version ? d : clone(def);
  }
  const save = d => write(DATA_KEY, d);
  const reset = () => { try { localStorage.removeItem(DATA_KEY); } catch (e) {} };
  /* Poradna – články (stejný testovací režim) */
  const POR_KEY = 'havarix-poradna-v1';
  function getPoradna() {
    const d = read(POR_KEY, null);
    return d && window.HAVARIX_PORADNA_DEFAULT && d.version === window.HAVARIX_PORADNA_DEFAULT.version ? d : clone(window.HAVARIX_PORADNA_DEFAULT || {categories: [], articles: []});
  }
  const savePoradna = d => write(POR_KEY, d);
  const resetPoradna = () => { try { localStorage.removeItem(POR_KEY); } catch (e) {} };
  const inquiries = () => read(INQ_KEY, []);
  const saveInquiries = list => write(INQ_KEY, list);
  function addInquiry(i) {
    const list = inquiries();
    list.unshift({...i, id: 'P' + Date.now().toString(36).toUpperCase(), createdAt: new Date().toISOString(), status: 'nova'});
    return saveInquiries(list);
  }

  /* Odeslání formuláře. Na hostingu jde na poptavka.php (e-mail majiteli + potvrzení zákazníkovi).
     Na testovacím náhledu (GitHub, náš počítač) se nic neodesílá, jen se uloží do prohlížeče. */
  const TEST = /(^|\.)github\.io$/.test(location.hostname) || location.port === '8793' || location.protocol === 'file:';
  async function shrink(file) {
    try {
      const b = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(b.width, b.height)), c = document.createElement('canvas');
      c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
      return await new Promise(r => c.toBlob(r, 'image/jpeg', .82));
    } catch (e) { return null; }
  }
  async function send(data, files = []) {
    if (TEST) return {ok: addInquiry(data), test: true};
    try {
      const fd = new FormData(); fd.append('data', JSON.stringify(data));
      for (const f of files.slice(0, 6)) { const b = await shrink(f); if (b) fd.append('fotky[]', b, 'foto.jpg'); }
      const r = await fetch('poptavka.php', {method: 'POST', body: fd}), j = await r.json();
      return {ok: r.ok && j.ok === true, confirmed: !!j.potvrzeni, error: j.chyba};
    } catch (e) { return {ok: false}; }
  }

  /* pomocné výpočty cen (ceny se zadávají bez DPH) */
  const withVat = (price, d) => price == null ? null : Math.round(price * (1 + (d.vatRate || 21) / 100));
  const fmt = n => n == null ? '' : n.toLocaleString('cs-CZ') + ' Kč';
  const tierFor = (item, days) => (item.prices || []).find(t => days >= t.from && (t.to == null || days <= t.to));
  const fromPrice = item => { const p = (item.prices || []).map(t => t.price).filter(v => v != null); return p.length ? Math.min(...p) : null; };
  const tierLabel = t => t.to == null ? `${t.from} a více dní` : `${t.from}–${t.to} dní`;

  return {get, save, reset, getPoradna, savePoradna, resetPoradna, inquiries, saveInquiries, addInquiry, send, TEST, withVat, fmt, tierFor, fromPrice, tierLabel};
})();
