// TikTok pages inside the admin panel: same sign-in as the panel itself (staff only), no shared password.
(() => {
  const sb = window.supabase.createClient('https://yigedrshfiftehckksil.supabase.co', 'sb_publishable_YzP8m5aSIhN-_ple0F06ag_UQjOFYq0',
    { auth: { detectSessionInUrl: false, storageKey: '7l-admin-auth' } });
  const out = () => location.replace('/');
  const never = () => new Promise(() => {});
  document.documentElement.style.visibility = 'hidden';
  const ready = sb.auth.getSession().then(async ({ data }) => {
    if (!data.session) { out(); return never(); }
    const { data: me, error } = await sb.rpc('adm_me');
    if (error || !me || !me.ok) { out(); return never(); }
    document.documentElement.style.visibility = '';
    return me;
  }, () => { out(); return never(); });
  // the customer's charging page lives on the store now
  const customerLink = (id, token) => `https://7lwanystore.com/tiktok/?order=${id}&t=${token}`;
  // signed out or not staff any more → back to the panel's sign-in; anything else is shown where it happened
  const denied = (msg) => !msg || /not_staff|JWT|jwt|401|42501/.test(String(msg));
  window.TT = { sb, ready, out, customerLink, denied };
})();
