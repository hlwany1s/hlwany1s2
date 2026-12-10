/* Signed-in customer, for the store pages. Loads the auth library only when a session is stored. */
(() => {
  'use strict';
  const URL = 'https://yigedrshfiftehckksil.supabase.co';
  const KEY = 'sb_publishable_YzP8m5aSIhN-_ple0F06ag_UQjOFYq0';
  const LS = 'sb-yigedrshfiftehckksil-auth-token';
  let sb = null, loading = null;
  // An invite link (?ref=CODE) is remembered until the visitor opens an account.
  try { const rc = new URLSearchParams(location.search).get('ref'); if (rc && /^[A-Za-z0-9]{6}$/.test(rc)) localStorage.setItem('7l_ref', rc.toUpperCase()); } catch (e) {}
  const has = () => { try { return !!localStorage.getItem(LS); } catch (e) { return false; } };
  const load = () => loading || (loading = new Promise((res, rej) => {
    if (window.supabase && window.supabase.createClient) return res();
    const s = document.createElement('script'); s.src = '/vendor/supabase.js'; s.onload = res; s.onerror = rej; document.head.append(s);
  }));
  async function session() {
    if (!has()) return null;
    try {
      await load();
      sb = sb || window.supabase.createClient(URL, KEY, { auth: { flowType: 'pkce', detectSessionInUrl: false } });
      const { data } = await sb.auth.getSession();
      return data.session || null;
    } catch (e) { return null; }
  }
  // Wallet state, kept for a few seconds so a page that redraws its pay step does not ask again each time.
  let walAt = 0, wal = null;
  async function wallet(fresh) {
    if (!fresh && Date.now() - walAt < 15000) return wal;
    const s = await session(); walAt = Date.now(); wal = null;
    if (!s) return null;
    try { const r = await sb.rpc('acct_wallet'); wal = r.data && r.data.enabled ? r.data : null; } catch (e) { wal = null; }
    return wal;
  }
  const money = n => Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' ج';
  // Puts a "pay from the wallet" box right after `anchor` when the signed-in customer has a wallet.
  // o = { service, id, token, price, onPaid, first, onOther }
  // first: when the balance covers the order, the wallet is the whole pay step — one tap pays,
  //        and the transfer only shows if the customer picks it (onOther).
  // Resolves { enough } so the page knows whether to show the transfer.
  async function offerWallet(anchor, o) {
    const w = await wallet(); if (!w || !anchor || !anchor.isConnected) return { enough: false };
    const old = anchor.parentNode.querySelector('[data-wallet-box]'); if (old) old.remove();
    const box = document.createElement('div'); box.setAttribute('data-wallet-box', '');
    const enough = Number(w.balance) >= Number(o.price);
    const first = !!(o.first && enough);
    box.style.cssText = first
      ? 'margin:4px 0 14px;padding:18px 16px;border:1px solid rgba(46,242,194,.5);border-radius:18px;background:radial-gradient(120% 90% at 50% 0%,rgba(46,242,194,.16),rgba(46,242,194,.04) 60%);text-align:center;font-size:15px;line-height:1.8'
      : 'margin:14px 0;padding:14px;border:1px solid rgba(46,242,194,.45);border-radius:14px;background:rgba(46,242,194,.07);text-align:center;font-size:15px;line-height:1.8';
    const msg = document.createElement('div'); msg.style.cssText = 'font-size:13.5px;min-height:20px;color:#FF8A8A';
    if (first) {
      const row = (k, v, strong) => { const d = document.createElement('div'); d.style.cssText = 'display:flex;justify-content:space-between;gap:10px;font-size:14.5px;padding:2px 2px'; const a = document.createElement('span'); a.textContent = k; a.style.opacity = '.75'; const b = document.createElement('b'); b.textContent = v; if (strong) b.style.color = '#7CF5D8'; d.append(a, b); return d; };
      const t = document.createElement('div'); t.textContent = 'هتدفع من رصيد محفظتك'; t.style.cssText = 'font-weight:700;font-size:17px;margin-bottom:8px';
      box.append(t, row('رصيدك', money(w.balance)), row('المطلوب', money(o.price)), row('هيفضل معاك', money(Number(w.balance) - Number(o.price)), true));
    } else {
      const line = document.createElement('div'); line.textContent = 'رصيد محفظتك: ' + money(w.balance); box.append(line);
    }
    if (enough) {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = 'ادفع ' + money(o.price) + ' من المحفظة';
      b.style.cssText = 'margin-top:10px;width:100%;min-height:52px;border:0;border-radius:14px;background:linear-gradient(135deg,#10B981,#047857);color:#fff;font:inherit;font-size:16px;font-weight:700;cursor:pointer';
      // the wallet-first step pays on the first tap (the button names the amount); the side box asks twice
      let sure = first;
      b.onclick = async () => {
        if (!sure) { sure = true; b.textContent = 'متأكد؟ دوس تاني وهيتخصم ' + money(o.price); return; }
        b.disabled = true; b.textContent = 'بندفع…'; msg.textContent = '';
        let r; try { r = (await sb.rpc('acct_pay_wallet', { p_service: o.service, p_id: o.id, p_token: o.token })).data; } catch (e) { r = null; }
        walAt = 0;
        if (r && r.ok) { box.textContent = 'اتدفع من المحفظة ✓'; if (o.onPaid) o.onPaid(); return; }
        b.disabled = false; sure = first; b.textContent = 'ادفع ' + money(o.price) + ' من المحفظة';
        msg.textContent = r && r.error === 'insufficient' ? 'الرصيد مش مكفي.' : r && r.error === 'not_waiting' ? 'الطلب ده مش مستني دفع.' : r && r.error === 'locked' ? 'الحساب موقوف. كلّم الدعم.' : 'الدفع ما تمّش. جرّب تاني.';
        if (r && r.error === 'insufficient' && o.onOther) o.onOther();
      };
      box.append(b, msg);
      if (first && o.onOther) {
        const other = document.createElement('button'); other.type = 'button'; other.textContent = 'عايز أدفع بتحويل';
        other.style.cssText = 'margin-top:2px;border:0;background:none;color:inherit;opacity:.7;font:inherit;font-size:13.5px;text-decoration:underline;cursor:pointer';
        other.onclick = () => { other.remove(); o.onOther(); };
        box.append(other);
      } else if (!first) {
        const or = document.createElement('div'); or.textContent = 'أو حوّل بالطريقة العادية تحت'; or.style.cssText = 'font-size:13px;opacity:.7;margin-top:6px';
        box.append(or);
      }
    } else {
      const a = document.createElement('a'); a.href = '/account/'; a.textContent = 'الرصيد مش مكفي للطلب ده. اشحن المحفظة'; a.style.cssText = 'font-size:13.5px;color:#7CF5D8;text-decoration:underline';
      box.append(a);
    }
    anchor.after(box);
    return { enough };
  }
  window.acct = {
    has, wallet, offerWallet,
    token: async () => { const s = await session(); return s ? s.access_token : null; },
    // Accounts opened with the phone alone carry a placeholder sign-in address, not a real email.
    email: async () => { const s = await session(); const e = (s && s.user && s.user.email) || ''; return e && !/@tg\.7lwanystore\.com$/i.test(e) ? e : null; }
  };
})();
