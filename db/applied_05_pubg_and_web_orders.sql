-- PUBG Mobile top-up by player ID (supplier G2Bulk game "pubgm"), website-only orders,
-- and a website-orders view for the admin panel (separate from the Telegram/manual orders).

-- ---------- catalogue ----------
create table if not exists public.pubg_items (
  id integer primary key,                       -- supplier catalogue id (G2Bulk /v1/games/pubgm/catalogue)
  grp text not null check (grp in ('uc', 'wow', 'prime', 'pass', 'pack')),
  name_ar text not null,
  sup_name text not null,
  qty integer,
  cost_usd numeric not null check (cost_usd > 0),
  price_egp numeric not null check (price_egp > 0),
  active boolean not null default true,
  sort integer not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.pubg_items enable row level security;
revoke all on public.pubg_items from anon, authenticated;

with c(id, grp, name_ar, sup_name, qty, cost, sort) as (values
  (264, 'uc', '60 شدة', '60', 60, 0.91, 1),
  (248, 'uc', '325 شدة', '325', 325, 4.57, 2),
  (258, 'uc', '660 شدة', '660', 660, 9.139, 3),
  (239, 'uc', '985 شدة', '985', 985, 13.5, 4),
  (265, 'uc', '1,320 شدة', '1320', 1320, 18, 5),
  (253, 'uc', '1,800 شدة', '1800', 1800, 22.858, 6),
  (259, 'uc', '2,460 شدة', '2460', 2460, 31.5, 7),
  (270, 'uc', '3,850 شدة', '3850', 3850, 45.696, 8),
  (254, 'uc', '5,650 شدة', '5650', 5650, 67.5, 9),
  (227, 'uc', '8,100 شدة', '8100', 8100, 91.402, 10),
  (235, 'uc', '11,950 شدة', '11950', 11950, 135, 11),
  (230, 'uc', '16,200 شدة', '16200', 16200, 178.49, 12),
  (278, 'uc', '24,300 شدة', '24300', 24300, 263.792, 13),
  (251, 'uc', '32,400 شدة', '32400', 32400, 356.98, 14),
  (7248, 'wow', '60 WOW كوينز', '60 WOW Coins', 60, 0.898, 1),
  (7249, 'wow', '325 WOW كوينز', '325 WOW Coins', 325, 4.6, 2),
  (7250, 'wow', '660 WOW كوينز', '660 WOW Coins', 660, 9.211, 3),
  (7251, 'wow', '1,800 WOW كوينز', '1800 WOW Coins', 1800, 23.021, 4),
  (7252, 'wow', '3,850 WOW كوينز', '3850 WOW Coins', 3850, 46.033, 5),
  (7253, 'wow', '8,100 WOW كوينز', '8100 WOW Coins', 8100, 92.086, 6),
  (8817, 'prime', 'برايم — أسبوع', 'Prime (1 Week)', null, 0.337, 1),
  (280, 'prime', 'برايم — شهر', 'Prime (1 Month)', null, 0.88, 2),
  (246, 'prime', 'برايم — 6 شهور', 'Prime (6 Months)', null, 5.28, 3),
  (229, 'prime', 'برايم — سنة', 'Prime (12 Months)', null, 10.56, 4),
  (269, 'prime', 'برايم بلس — شهر', 'Prime Plus (1 Month)', null, 8.8, 5),
  (257, 'prime', 'برايم بلس — 6 شهور', 'Prime Plus (6 Months)', null, 52, 6),
  (256, 'prime', 'برايم بلس — سنة', 'Prime Plus (12 Months)', null, 105, 7),
  (255, 'pass', 'رويال باس إيليت (ليفل 1–50)', 'Elite Pass LV1-50', null, 5.3, 1),
  (279, 'pass', 'رويال باس إيليت (ليفل 1–100)', 'Elite Pass LV1-100', null, 10.692, 2),
  (228, 'pass', 'رويال باس إيليت بلس (ليفل 1–100)', 'Elite Pass Plus LV1-100', null, 25.719, 3),
  (225, 'pack', 'باك أول شحنة', 'First Purchase Pack', null, 0.88, 1),
  (231, 'pack', 'عرض الأسبوع 1', 'Weekly Deal Pack 1', null, 0.882, 2),
  (247, 'pack', 'عرض الأسبوع 2', 'Weekly Deal Pack 2', null, 2.625, 3),
  (275, 'pack', 'باك الشعار الأسطوري الأسبوعي', 'Weekly Mythic Emblem Value Pack', null, 2.625, 4),
  (274, 'pack', 'باك مواد تطوير السلاح', 'Upgradable Firearm Materials Pack', null, 2.636, 5),
  (263, 'pack', 'باك الشعار الأسطوري', 'Mythic Emblem Pack', null, 4.389, 6)
)
insert into public.pubg_items (id, grp, name_ar, sup_name, qty, cost_usd, price_egp, sort)
select id, grp, name_ar, sup_name, qty, cost,
       -- starting price: supplier cost × the dollar rate in settings × 1.10, rounded up to 5 EGP (editable in the admin panel)
       greatest(10, ceil(cost * coalesce((select value::numeric from public.settings where key = 'usd_egp'), 55) * 1.10 / 5) * 5), sort
  from c
on conflict (id) do nothing;

-- ---------- orders ----------
create sequence if not exists public.pubg_order_no_seq start 1;
create table if not exists public.pubg_orders (
  id uuid primary key default gen_random_uuid(),
  access_token text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  order_no bigint not null default nextval('public.pubg_order_no_seq'),
  item_id integer not null references public.pubg_items(id),
  item_name text not null,
  player_id text not null,
  price_egp numeric not null,
  cost_usd numeric,
  status text not null default 'pending_payment'
    check (status in ('pending_payment', 'submitted', 'paid', 'recharging', 'done', 'failed', 'unpaid', 'rejected', 'cancelled')),
  contact_phone text,
  vf_to text, vf_provider text, pay_opts text,
  pay_phone text, pay_ipa text, pay_proof text, pay_submitted_at timestamptz, paid_at timestamptz, pay_note text,
  refunded boolean not null default false,
  sup_order_id text, sup_status text, error text, closed_by text,
  account_id uuid, contact_email text,
  created_ip text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  finished_at timestamptz
);
alter sequence public.pubg_order_no_seq owned by public.pubg_orders.order_no;
create unique index if not exists pubg_orders_no on public.pubg_orders (order_no);
create index if not exists pubg_orders_account on public.pubg_orders (account_id, created_at desc);
create index if not exists pubg_orders_created on public.pubg_orders (created_at desc);
alter table public.pubg_orders enable row level security;
revoke all on public.pubg_orders from anon, authenticated;

drop trigger if exists acct_stamp on public.pubg_orders;
create trigger acct_stamp before insert on public.pubg_orders for each row execute function public.acct_stamp_order();

create or replace function public.pubg_touch() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists pubg_orders_touch on public.pubg_orders;
create trigger pubg_orders_touch before update on public.pubg_orders for each row execute function public.pubg_touch();

-- ---------- public: catalogue ----------
create or replace function public.pubg_catalog() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'grp', grp, 'name', name_ar, 'qty', qty, 'price', price_egp)
                            order by array_position(array['uc', 'wow', 'prime', 'pass', 'pack'], grp), sort), '[]'::jsonb)
    from public.pubg_items where active;
$$;

-- ---------- customer: order (needs a signed-in account) ----------
create or replace function public.pubg_web_order(p_item integer, p_player text, p_contact text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); it public.pubg_items; a public.tiktok_admin; o public.pubg_orders;
  ph text; pid text; ip text := public.tiktok_req_ip(); st text;
begin
  if uid is null then return jsonb_build_object('ok', false, 'error', 'need_account'); end if;
  select status into st from public.acct_profiles where user_id = uid;
  if st = 'locked' then return jsonb_build_object('ok', false, 'error', 'locked'); end if;
  select * into it from public.pubg_items where id = p_item and active;
  if it.id is null then return jsonb_build_object('ok', false, 'error', 'bad_item'); end if;
  pid := translate(regexp_replace(coalesce(p_player, ''), '[^0-9٠-٩]', '', 'g'), '٠١٢٣٤٥٦٧٨٩', '0123456789');
  if pid !~ '^[0-9]{5,15}$' then return jsonb_build_object('ok', false, 'error', 'bad_player'); end if;
  ph := translate(regexp_replace(coalesce(p_contact, ''), '[^0-9٠-٩]', '', 'g'), '٠١٢٣٤٥٦٧٨٩', '0123456789');
  if ph ~ '^20' and length(ph) = 12 then ph := substr(ph, 2); end if;
  if ph !~ '^01[0125][0-9]{8}$' then return jsonb_build_object('ok', false, 'error', 'bad_phone'); end if;
  if (select count(*) from public.pubg_orders where (account_id = uid or created_ip = ip) and created_at > now() - interval '1 hour') >= 30 then
    return jsonb_build_object('ok', false, 'error', 'too_many');
  end if;
  select * into a from public.tiktok_admin where id = 1;
  if a.vf_number is null then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
  insert into public.pubg_orders (item_id, item_name, player_id, price_egp, cost_usd, contact_phone, vf_to, vf_provider, pay_opts, created_ip)
  values (it.id, it.name_ar, pid, it.price_egp, it.cost_usd, ph, a.vf_number, coalesce(a.vf_provider, 'vodafone'),
          case when public.vf_instapay_info() is not null then 'wallet,instapay' else 'wallet' end, ip)
  returning * into o;
  return jsonb_build_object('ok', true, 'id', o.id, 'token', o.access_token, 'no', o.order_no);
end $$;

create or replace function public.pubg_web_status(p_id uuid, p_token text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare o public.pubg_orders; ip json;
begin
  select * into o from public.pubg_orders where id = p_id and access_token = p_token;
  if o.id is null then return jsonb_build_object('ok', false); end if;
  ip := case when o.pay_opts like '%instapay%' then public.vf_instapay_info() end;
  return jsonb_build_object('ok', true, 'no', o.order_no, 'item', o.item_name, 'player', o.player_id, 'price', o.price_egp,
    'status', o.status, 'vf_to', o.vf_to, 'vf_provider', o.vf_provider,
    'instapay', case when ip is not null then ip->>'number' end, 'contact', o.contact_phone);
end $$;

create or replace function public.pubg_alert(p_id uuid, p_how text)
returns void language plpgsql security definer set search_path = '' as $$
declare o public.pubg_orders;
begin
  select * into o from public.pubg_orders where id = p_id;
  if o.id is null then return; end if;
  perform public.tg_send_web('🎮 <b>طلب ببجي من الموقع #' || o.order_no || '</b>' || E'\n' ||
    public.tg_esc(o.item_name) || ' · ' || to_char(o.price_egp, 'FM999,999') || 'ج' || E'\n' ||
    'ID اللاعب: <code>' || o.player_id || '</code>' || E'\n' || p_how || E'\n' ||
    'واتساب العميل: ' || coalesce(o.contact_phone, '—') || E'\n' ||
    'افتحه من لوحة الأدمن ← طلبات الموقع');
exception when others then null;
end $$;

create or replace function public.pubg_web_pay(p_id uuid, p_token text, p_phone text, p_proof text, p_ipa text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare o public.pubg_orders; ph text; ipa text;
begin
  ipa := nullif(lower(regexp_replace(coalesce(p_ipa, ''), '\s', '', 'g')), '');
  if ipa is not null then
    if ipa !~ '@' then ipa := ipa || '@instapay'; end if;
    if ipa !~ '^[a-z0-9._-]{2,40}@instapay$' then return jsonb_build_object('ok', false, 'error', 'bad_ipa'); end if;
  else
    ph := translate(regexp_replace(coalesce(p_phone, ''), '[^0-9٠-٩]', '', 'g'), '٠١٢٣٤٥٦٧٨٩', '0123456789');
    if ph ~ '^20' and length(ph) = 12 then ph := substr(ph, 2); end if;
    if ph !~ '^01[0125][0-9]{8}$' then return jsonb_build_object('ok', false, 'error', 'bad_phone'); end if;
  end if;
  if p_proof is null or p_proof !~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$' or length(p_proof) > 700000 then
    return jsonb_build_object('ok', false, 'error', 'bad_proof'); end if;
  update public.pubg_orders set pay_phone = ph, pay_ipa = ipa, pay_proof = p_proof, pay_submitted_at = now(), status = 'submitted'
   where id = p_id and access_token = p_token and status = 'pending_payment' returning * into o;
  if o.id is null then return jsonb_build_object('ok', false, 'error', 'not_waiting'); end if;
  perform public.pubg_alert(o.id, 'حوّل من: ' || public.tg_esc(coalesce(o.pay_ipa, o.pay_phone, '?')) || ' على ' || public.tg_esc(coalesce(o.vf_to, '?')));
  return jsonb_build_object('ok', true);
end $$;

grant execute on function public.pubg_catalog() to anon, authenticated;
grant execute on function public.pubg_web_order(integer, text, text) to authenticated;
revoke execute on function public.pubg_web_order(integer, text, text) from public, anon;
grant execute on function public.pubg_web_status(uuid, text) to anon, authenticated;
grant execute on function public.pubg_web_pay(uuid, text, text, text, text) to anon, authenticated;
revoke execute on function public.pubg_alert(uuid, text) from public, anon, authenticated;
revoke execute on function public.pubg_touch() from public, anon, authenticated;

-- Applied as separate migrations in the same change:
--   pubg_wallet_account_pages_and_admin_web_orders: acct_pay_wallet / acct_my_orders / acct_order_detail with PUBG,
--     adm_orders(..., p_source), adm_web_stats, adm_pubg_do, adm_pubg_proof, adm_pubg_items, adm_pubg_item_set.
--   web_orders_need_a_signed_in_account: tiktok_web_order, itunes_web_order, itunes_web_cart_order and sc_start
--     return {ok:false, error:'need_account'} when auth.uid() is null.
--   store_media_bucket_and_pubg_images_prices: public bucket "store-media" (product pictures only, webp/png/jpeg ≤200 KB),
--     pubg_items.img (picture name under store-media/pubg/), 325 UC → 300 EGP, Elite Pass Plus hidden, pubg_catalog returns img.
--     Pictures copied once from the official Midasbuy store pages; the one-off upload function (media-put) is retired (410).
--   pubg_player_names / pubg_player_names_in_orders: pubg_players cache (player_id → valid, in-game name), pubg_orders.player_name
--     stamped on insert, IDs known not to exist are refused, name shown in status / account detail / admin list.
--   Edge function pubg-player: GET ?id= → G2Bulk /v1/games/checkPlayerId (public, no key), cached a day.
--   pubg_supplier_fulfilment: paid order → pubg_on_paid trigger → edge function pubg-fulfil (vault secret pubg_fulfil_secret)
--     → G2Bulk POST /v1/games/pubgm/order (X-Idempotency-Key = sup_idem). pubg_claim / pubg_sup_update (sent, done, failed + wallet
--     refund + Telegram, hold = back to paid and retried every 5 min, max 6 tries). Key in edge secret G2BULK_API_KEY (set by owner).
--   pubg_fulfil_minute_tick: cron "pubg-fulfil-tick" every minute polls /v1/games/order/status until COMPLETED / FAILED.
--   pubg_wallet_transfer_auto_match: pubg_vf_claims (+ guard), the TikTok / Supercell / top-up guards and matchers skip PUBG-used
--     messages, pubg_vf_match() runs inside vf_timeout (every 15 s): exact sender (phone, or InstaPay username) and full amount →
--     paid → supplier. Same sender waiting elsewhere, or less money than the price → left for a person, with a note.
--   web_order_numbers_step_7_then_8: website order numbers (itunes_web_orders, sc_orders, pubg_orders) = base + 7n + floor(n/2)
--     via web_next_no(tbl) and web_no_base (base = the number each table was at). TikTok numbering unchanged.
