-- Prices in the panel: the team reads them (the calculator uses them); owners change one row at a time, every change is logged.
create or replace function public.adm_prices() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.adm_staff := public.adm_need();
begin
  return jsonb_build_object(
    'tiktok', (select coalesce(jsonb_agg(jsonb_build_object('coins', coins, 'price', price_egp) order by coins), '[]'::jsonb) from public.tiktok_prices),
    'itunes', (select coalesce(jsonb_agg(jsonb_build_object('country', country, 'value', value, 'price', price_egp, 'active', active) order by country, value), '[]'::jsonb) from public.itunes_web_prices));
end $$;

-- p_price null removes the package. At least one package always stays.
create or replace function public.adm_tiktok_price_set(p_coins int, p_price numeric) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.adm_staff := public.adm_need(true); old numeric;
begin
  if p_coins is null or p_coins < 1 or p_coins > 10000000 then return jsonb_build_object('ok', false, 'msg', 'عدد العملات مش صح'); end if;
  select price_egp into old from public.tiktok_prices where coins = p_coins;
  if p_price is null then
    if old is null then return jsonb_build_object('ok', false, 'msg', 'الباقة دي مش موجودة'); end if;
    if (select count(*) from public.tiktok_prices) <= 1 then return jsonb_build_object('ok', false, 'msg', 'لازم تفضل باقة واحدة على الأقل'); end if;
    delete from public.tiktok_prices where coins = p_coins;
  else
    if p_price <= 0 or p_price >= 100000000 then return jsonb_build_object('ok', false, 'msg', 'السعر مش صح'); end if;
    insert into public.tiktok_prices (coins, price_egp) values (p_coins, p_price)
      on conflict (coins) do update set price_egp = excluded.price_egp, updated_at = now();
  end if;
  perform public.adm_note(s.email, 'price_tiktok', p_coins::text, jsonb_build_object('from', old, 'to', p_price));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.adm_itunes_price_set(p_country text, p_value numeric, p_price numeric, p_active boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.adm_staff := public.adm_need(true); o public.itunes_web_prices;
begin
  select * into o from public.itunes_web_prices where country = p_country and value = p_value;
  if o.country is null then return jsonb_build_object('ok', false, 'msg', 'الفئة دي مش موجودة'); end if;
  if p_price is null or p_price <= 0 or p_price >= 10000000 then return jsonb_build_object('ok', false, 'msg', 'السعر مش صح'); end if;
  update public.itunes_web_prices set price_egp = p_price, active = coalesce(p_active, active) where country = p_country and value = p_value;
  perform public.adm_note(s.email, 'price_itunes', p_country || ' ' || p_value, jsonb_build_object('from', o.price_egp, 'to', p_price, 'active', coalesce(p_active, o.active)));
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.adm_prices(), public.adm_tiktok_price_set(int, numeric), public.adm_itunes_price_set(text, numeric, numeric, boolean) from public, anon;
grant execute on function public.adm_prices(), public.adm_tiktok_price_set(int, numeric), public.adm_itunes_price_set(text, numeric, numeric, boolean) to authenticated;
