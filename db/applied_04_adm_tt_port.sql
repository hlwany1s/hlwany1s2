-- TikTok panel moves into the admin panel: every old password function gets a twin that needs a signed-in staff member instead.
do $$
declare r record; def text; nm text; guard text := 'if not tiktok_admin_ok(p_pass) then return json_build_object(''denied'', true); end if;';
  writes text[] := array['action','link_msg','msg_review','new_order','set_prices','set_vf','vf_anchor','wallet_add','wallet_save','push_sub'];
  repl text; n int := 0;
begin
  for r in select p.oid, p.proname from pg_proc p join pg_namespace s on s.oid = p.pronamespace
            where s.nspname = 'public' and p.proname like 'tiktok\_admin\_%' and p.proname not in ('tiktok_admin_ok','tiktok_admin_do','tiktok_admin_set_pass') loop
    nm := substr(r.proname, 14);
    def := pg_get_functiondef(r.oid);
    if position(guard in def) = 0 then raise exception 'no guard in %', r.proname; end if;
    repl := 'perform public.adm_need(false);';
    if nm = any(writes) then repl := repl || E'\n  perform public.adm_note((public.adm_who()).email, ''tiktok_' || nm || ''', null, null);'; end if;
    def := replace(def, guard, repl);
    def := regexp_replace(def, 'FUNCTION public\.' || r.proname || '\(p_pass text(, )?', 'FUNCTION public.adm_tt_' || nm || '(');
    if def ~ 'p_pass' then raise exception 'p_pass left in %', r.proname; end if;
    execute def;
    execute format('revoke all on function public.adm_tt_%s(%s) from public, anon', nm,
      (select pg_get_function_identity_arguments(oid) from pg_proc where proname = 'adm_tt_' || nm));
    execute format('grant execute on function public.adm_tt_%s(%s) to authenticated', nm,
      (select pg_get_function_identity_arguments(oid) from pg_proc where proname = 'adm_tt_' || nm));
    n := n + 1;
  end loop;
  raise notice 'made % functions', n;
end $$;
