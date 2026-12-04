/* Signed-in customer, for the store pages. Loads the auth library only when a session is stored. */
(() => {
  'use strict';
  const URL = 'https://yigedrshfiftehckksil.supabase.co';
  const KEY = 'sb_publishable_YzP8m5aSIhN-_ple0F06ag_UQjOFYq0';
  const LS = 'sb-yigedrshfiftehckksil-auth-token';
  let sb = null, loading = null;
  const has = () => { try { return !!localStorage.getItem(LS); } catch (e) { return false; } };
  const load = () => loading || (loading = new Promise((res, rej) => {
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
  window.acct = {
    has,
    token: async () => { const s = await session(); return s ? s.access_token : null; },
    // Accounts opened with the phone alone carry a placeholder sign-in address, not a real email.
    email: async () => { const s = await session(); const e = (s && s.user && s.user.email) || ''; return e && !/@tg\.7lwanystore\.com$/i.test(e) ? e : null; }
  };
})();
