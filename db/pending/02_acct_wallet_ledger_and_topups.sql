-- PENDING (not applied yet): migration name acct_wallet_ledger_and_topups, project yigedrshfiftehckksil.
-- Waiting for the owner's confirmation prompt. Apply as is with apply_migration, then run the rolled-back tests.

-- ===== Customer wallet (EGP). Money moves only through acct_wallet_post; the ledger is append-only. =====
create table if not exists public.acct_wallets (
  user_id uuid primary key references auth.users(id),
  balance numeric(12,2) not null default 0 check (balance >= 0),
  updated_at timestamptz not null default now()
);
create table if not exists public.acct_wallet_tx (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id),
  kind text not null check (kind in ('topup', 'purchase', 'refund', 'cashback', 'referral', 'gift', 'adjust', 'expire')),
  amount numeric(12,2) not null check (amount <> 0),
  balance_after numeric(12,2) not null check (balance_after >= 0),
  ref text,
  note text,
  by text,
  created_at timestamptz not null default now()
);
create index if not exists acct_wallet_tx_user on public.acct_wallet_tx (user_id, id desc);
create unique index if not exists acct_wallet_tx_once on public.acct_wallet_tx (kind, ref) where kind in ('topup', 'purchase', 'refund') and ref is not null;
alter table public.acct_wallets enable row level security;
alter table public.acct_wallet_tx enable row level security;

create or replace function public.acct_wallet_tx_frozen() returns trigger language plpgsql set search_path = '' as $$
begin raise exception 'wallet_ledger_is_append_only'; end $$;
drop trigger if exists acct_wallet_tx_frozen on public.acct_wallet_tx;
create trigger acct_wallet_tx_frozen before update or delete on public.acct_wallet_tx for each row execute function public.acct_wallet_tx_frozen();

create or replace function public.acct_wallet_post(p_user uuid, p_kind text, p_amount numeric, p_ref text, p_note text, p_by text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare w public.acct_wallets; nb numeric; tid bigint;
begin
  if p_user is null or p_amount is null or p_amount = 0 or round(p_amount, 2) <> p_amount then raise exception 'wallet_bad_amount'; end if;
  insert into public.acct_wallets (user_id) values (p_user) on conflict do nothing;
  select * into w from public.acct_wallets where user_id = p_user for update;
  nb := w.balance + p_amount;
  if nb < 0 then raise exception 'wallet_insufficient'; end if;
  if p_kind = 'topup' and nb > 50000 then raise exception 'wallet_over_cap'; end if;
  insert into public.acct_wallet_tx (user_id, kind, amount, balance_after, ref, note, by) values (p_user, p_kind, p_amount, nb, p_ref, left(p_note, 300), p_by) returning id into tid;
  update public.acct_wallets set balance = nb, updated_at = now() where user_id = p_user;
  return tid;
end $$;

-- The wallet is open to everyone once the owner turns it on; before that only the team's own accounts see it (to try it).
create or replace function public.acct_wallet_on(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select value = '1' from public.settings where key = 'wallet_enabled'), false)
      or exists (select 1 from public.adm_staff s where s.user_id = p_user and s.active) $$;

-- ===== Top-up by transfer: credited only from the received transfer message =====
create table if not exists public.acct_topups (
  id uuid primary key default gen_random_uuid(),
  no bigint generated always as identity,
  user_id uuid not null references auth.users(id),
  amount numeric(12,2) not null check (amount > 0),
  pay_phone text,
  pay_ipa text,
  vf_to text,
  vf_provider text,
  ipa_to text,
  status text not null default 'pending' check (status in ('pending', 'paid', 'expired', 'cancelled', 'review')),
  note text,
  credited numeric(12,2),
  tx_id bigint,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 minutes',
  paid_at timestamptz,
  check ((pay_phone is null) <> (pay_ipa is null))
);
create index if not exists acct_topups_user on public.acct_topups (user_id, created_at desc);
create index if not exists acct_topups_open on public.acct_topups (status, created_at) where status in ('pending', 'expired', 'review');
create unique index if not exists acct_topups_one_pending on public.acct_topups (user_id) where status = 'pending';
create table if not exists public.acct_topup_claims (
  msg_id bigint primary key references public.vf_messages(id),
  topup_id uuid not null references public.acct_topups(id),
  at timestamptz not null default now()
);
alter table public.acct_topups enable row level security;
alter table public.acct_topup_claims enable row level security;

-- One transfer message pays for one thing only: a TikTok order, a Supercell order, or a wallet top-up.
create or replace function public.acct_topup_claim_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.vf_messages m where m.id = new.msg_id and m.order_id is not null)
     or exists (select 1 from public.sc_vf_claims c where c.msg_id = new.msg_id) then
    raise exception 'transfer_already_used: message % is already used by an order', new.msg_id;
  end if;
  return new;
end $$;
drop trigger if exists acct_topup_claim_guard on public.acct_topup_claims;
create trigger acct_topup_claim_guard before insert on public.acct_topup_claims for each row execute function public.acct_topup_claim_guard();

create or replace function public.vf_claim_guard() returns trigger
language plpgsql security definer set search_path to 'public' as $function$
begin
  if new.order_id is not null and new.order_id is distinct from old.order_id then
    if exists (select 1 from sc_vf_claims c where c.msg_id = new.id) then
      raise exception 'transfer_already_used: message % is already used by a Supercell order', new.id;
    end if;
    if exists (select 1 from acct_topup_claims w where w.msg_id = new.id) then
      raise exception 'transfer_already_used: message % is already used by a wallet top-up', new.id;
    end if;
  end if;
  return new;
end $function$;

create or replace function public.sc_claim_guard() returns trigger
language plpgsql security definer set search_path to 'public' as $function$
begin
  if exists (select 1 from vf_messages m where m.id = new.msg_id and m.order_id is not null) then
    raise exception 'transfer_already_used: message % is already used by a TikTok order', new.msg_id;
  end if;
  if exists (select 1 from acct_topup_claims w where w.msg_id = new.msg_id) then
    raise exception 'transfer_already_used: message % is already used by a wallet top-up', new.msg_id;
  end if;
  return new;
end $function$;

-- The two order matchers skip messages a top-up already took (every place they skip Supercell claims).
do $$
declare d text; a1 text := 'and not exists (select 1 from sc_vf_claims c where c.msg_id = vf_messages.id)'; a2 text := 'and not exists (select 1 from sc_vf_claims c where c.msg_id = m.id)'; n1 int; n2 int;
begin
  d := pg_get_functiondef('public.vf_match()'::regprocedure);
  n1 := (length(d) - length(replace(d, a1, ''))) / length(a1); n2 := (length(d) - length(replace(d, a2, ''))) / length(a2);
  if n1 <> 2 or n2 <> 1 or position('acct_topup_claims' in d) > 0 then raise exception 'vf_match anchors: % %', n1, n2; end if;
  d := replace(d, a1, a1 || ' and not exists (select 1 from acct_topup_claims w where w.msg_id = vf_messages.id)');
  d := replace(d, a2, a2 || ' and not exists (select 1 from acct_topup_claims w where w.msg_id = m.id)');
  execute d;
  d := pg_get_functiondef('public.sc_vf_match()'::regprocedure);
  n2 := (length(d) - length(replace(d, a2, ''))) / length(a2);
  if n2 <> 1 or position('acct_topup_claims' in d) > 0 then raise exception 'sc_vf_match anchors: %', n2; end if;
  execute replace(d, a2, a2 || ' and not exists (select 1 from acct_topup_claims w where w.msg_id = m.id)');
  -- the lines screen shows what a message was used for
  d := pg_get_functiondef('public.vf_panel_msgs(text,text,text,text,integer,integer,date,date)'::regprocedure);
  if position('v.order_id, o.order_no, v.raw,' in d) = 0 then raise exception 'vf_panel_msgs anchor'; end if;
  execute replace(d, 'v.order_id, o.order_no, v.raw,', 'v.order_id, o.order_no, v.raw, exists (select 1 from acct_topup_claims w where w.msg_id = v.id) as used_topup, exists (select 1 from sc_vf_claims c where c.msg_id = v.id) as used_sc,');
end $$;

create or replace function public.acct_topup_json(t public.acct_topups) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', t.id, 'no', t.no, 'amount', t.amount, 'status', t.status, 'from', coalesce(t.pay_ipa, t.pay_phone), 'to', t.vf_to, 'provider', t.vf_provider,
    'ipa_to', t.ipa_to, 'via', case when t.pay_ipa is null then 'wallet' else 'instapay' end, 'created_at', t.created_at, 'expires_at', t.expires_at, 'credited', t.credited, 'note', t.note) $$;

create or replace function public.acct_wallet() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); bal numeric; day numeric;
begin
  if uid is null or not public.acct_wallet_on(uid) then return jsonb_build_object('enabled', false); end if;
  select balance into bal from public.acct_wallets where user_id = uid;
  select coalesce(sum(amount), 0) into day from public.acct_wallet_tx where user_id = uid and kind = 'topup' and created_at > now() - interval '24 hours';
  return jsonb_build_object('enabled', true, 'balance', coalesce(bal, 0), 'cap', 50000, 'day_left', greatest(0, 20000 - day), 'min', 50,
    'instapay', public.vf_instapay_info() is not null,
    'pending', (select public.acct_topup_json(t) from public.acct_topups t where t.user_id = uid and t.status = 'pending'),
    'last', (select public.acct_topup_json(t) from public.acct_topups t where t.user_id = uid and t.status <> 'pending' and t.created_at > now() - interval '48 hours' order by t.created_at desc limit 1),
    'tx', (select coalesce(jsonb_agg(jsonb_build_object('kind', x.kind, 'amount', x.amount, 'after', x.balance_after, 'at', x.created_at, 'ref', x.ref) order by x.id desc), '[]'::jsonb)
             from (select * from public.acct_wallet_tx where user_id = uid order by id desc limit 40) x));
end $$;

create or replace function public.acct_topup_new(p_amount numeric, p_phone text, p_ipa text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); p public.acct_profiles; ph text; ipa text; bal numeric; day numeric; a public.tiktok_admin; t public.acct_topups; ip json;
begin
  if uid is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  select * into p from public.acct_profiles where user_id = uid;
  if p.user_id is null or p.status <> 'active' then return jsonb_build_object('ok', false, 'error', 'locked'); end if;
  if not public.acct_wallet_on(uid) then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
  if p_amount is null or p_amount <> trunc(p_amount) or p_amount < 50 or p_amount > 20000 then return jsonb_build_object('ok', false, 'error', 'bad_amount'); end if;
  ipa := nullif(lower(regexp_replace(coalesce(p_ipa, ''), '\s', '', 'g')), '');
  if ipa is not null then
    if ipa !~ '@' then ipa := ipa || '@instapay'; end if;
    if ipa !~ '^[a-z0-9._-]{2,40}@instapay$' then return jsonb_build_object('ok', false, 'error', 'bad_ipa'); end if;
  else
    ph := translate(regexp_replace(coalesce(p_phone, ''), '[^0-9٠-٩]', '', 'g'), '٠١٢٣٤٥٦٧٨٩', '0123456789');
    if ph ~ '^20' and length(ph) = 12 then ph := substr(ph, 2); end if;
    if ph !~ '^01[0125][0-9]{8}$' then return jsonb_build_object('ok', false, 'error', 'bad_phone'); end if;
  end if;
  if exists (select 1 from public.acct_topups where user_id = uid and status = 'pending') then return jsonb_build_object('ok', false, 'error', 'has_pending'); end if;
  if (select count(*) from public.acct_topups where user_id = uid and created_at > now() - interval '24 hours') >= 8 then return jsonb_build_object('ok', false, 'error', 'too_many'); end if;
  select coalesce(balance, 0) into bal from public.acct_wallets where user_id = uid;
  select coalesce(sum(amount), 0) into day from public.acct_wallet_tx where user_id = uid and kind = 'topup' and created_at > now() - interval '24 hours';
  if coalesce(bal, 0) + p_amount > 50000 then return jsonb_build_object('ok', false, 'error', 'over_cap', 'left', 50000 - coalesce(bal, 0)); end if;
  if day + p_amount > 20000 then return jsonb_build_object('ok', false, 'error', 'over_daily', 'left', greatest(0, 20000 - day)); end if;
  -- the same sender must not be waiting on something else: the transfer could not be told apart
  if exists (select 1 from public.acct_topups x where x.status = 'pending' and ((ipa is null and x.pay_phone = ph) or (ipa is not null and x.pay_ipa = ipa)))
     or exists (select 1 from public.tiktok_orders x where x.pay_method = 'vfcash' and x.paid_at is null and x.closed_at is null and x.pay_submitted_at > now() - interval '48 hours'
                  and x.status in ('pending_payment', 'needs_review') and ((ipa is null and x.pay_ipa is null and x.pay_phone = ph) or (ipa is not null and x.pay_ipa = ipa)))
     or exists (select 1 from public.sc_orders y where y.paid_at is null and y.pay_submitted_at > now() - interval '48 hours' and y.status in ('pending_payment', 'needs_review')
                  and ((ipa is null and y.pay_ipa is null and y.pay_phone = ph) or (ipa is not null and y.pay_ipa = ipa))) then
    return jsonb_build_object('ok', false, 'error', 'sender_busy');
  end if;
  select * into a from public.tiktok_admin where id = 1; ip := public.vf_instapay_info();
  if ipa is null and a.vf_number is null then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
  if ipa is not null and ip is null then return jsonb_build_object('ok', false, 'error', 'no_instapay'); end if;
  insert into public.acct_topups (user_id, amount, pay_phone, pay_ipa, vf_to, vf_provider, ipa_to)
  values (uid, p_amount, ph, ipa, a.vf_number, coalesce(a.vf_provider, 'vodafone'), ip->>'number') returning * into t;
  insert into public.acct_events (user_id, actor, kind, detail) values (uid, 'customer', 'topup_requested', jsonb_build_object('amount', p_amount, 'from', coalesce(ipa, ph)));
  return jsonb_build_object('ok', true, 'topup', public.acct_topup_json(t));
end $$;

create or replace function public.acct_topup_cancel(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  update public.acct_topups set status = 'cancelled', note = 'by_customer' where id = p_id and user_id = auth.uid() and status = 'pending';
  get diagnostics n = row_count;
  return jsonb_build_object('ok', n = 1);
end $$;

-- Credits one top-up from the given messages. Shared by the automatic matcher and the owner's manual credit.
create or replace function public.acct_topup_credit(t public.acct_topups, p_ids bigint[], p_by text) returns numeric
language plpgsql security definer set search_path = '' as $$
declare total numeric; txns text; tid bigint; p public.acct_profiles;
begin
  select sum(amount), string_agg(coalesce(txn_id, provider || '#' || id), '+' order by id) into total, txns from public.vf_messages where id = any(p_ids);
  insert into public.acct_topup_claims (msg_id, topup_id) select unnest(p_ids), t.id;
  tid := public.acct_wallet_post(t.user_id, 'topup', total, t.id::text, left(txns, 120), p_by);
  update public.acct_topups set status = 'paid', paid_at = now(), credited = total, tx_id = tid, note = case when p_by = 'system' then null else 'by ' || p_by end where id = t.id;
  insert into public.acct_events (user_id, actor, kind, detail) values (t.user_id, case when p_by = 'system' then 'system' else 'admin' end, 'wallet_topup', jsonb_build_object('amount', total, 'topup', t.no));
  select * into p from public.acct_profiles where user_id = t.user_id;
  begin
    perform public.tg_send_web('💰 <b>شحن محفظة #' || t.no || '</b>' || E'\n' || total || ' ج من ' || public.tg_esc(coalesce(t.pay_ipa, t.pay_phone)) || E'\n' ||
      'العميل: ' || public.tg_esc(coalesce(p.display_name, '') || case when p.username is not null then ' @' || p.username else '' end) ||
      case when total <> t.amount then E'\n' || '⚠️ كان طالب ' || t.amount || ' ج' else '' end);
  exception when others then null; end;
  return total;
end $$;

create or replace function public.acct_topup_tick() returns integer
language plpgsql security definer set search_path = '' as $$
declare t public.acct_topups; ids bigint[]; total numeric; bal numeric; day numeric; n int := 0;
begin
  -- 1) an order waiting on the same sender wins: the customer's newer intent
  update public.acct_topups t set status = 'cancelled', note = 'order_same_sender'
   where t.status = 'pending'
     and (exists (select 1 from public.tiktok_orders x where x.pay_method = 'vfcash' and x.paid_at is null and x.closed_at is null and x.pay_submitted_at > t.created_at
                    and x.status in ('pending_payment', 'needs_review') and ((t.pay_ipa is null and x.pay_ipa is null and x.pay_phone = t.pay_phone) or (t.pay_ipa is not null and x.pay_ipa = t.pay_ipa)))
       or exists (select 1 from public.sc_orders y where y.paid_at is null and y.pay_submitted_at > t.created_at and y.status in ('pending_payment', 'needs_review')
                    and ((t.pay_ipa is null and y.pay_ipa is null and y.pay_phone = t.pay_phone) or (t.pay_ipa is not null and y.pay_ipa = t.pay_ipa))));
  -- 2) transfers that arrived inside the request's window (a late message still counts for 48 hours)
  for t in select * from public.acct_topups where status in ('pending', 'expired') and created_at > now() - interval '48 hours' order by created_at for update skip locked loop
    select array_agg(id) into ids from (
      select m.id from public.vf_messages m
       where m.kind = 'in' and m.parse_ok and m.chain_ok is true and m.order_id is null
         and not exists (select 1 from public.sc_vf_claims c where c.msg_id = m.id)
         and not exists (select 1 from public.acct_topup_claims w where w.msg_id = m.id)
         and ((t.pay_ipa is null and m.other_phone = t.pay_phone) or (t.pay_ipa is not null and m.provider = 'instapay' and lower(m.other_name) = t.pay_ipa))
         and coalesce(m.txn_time, m.received_at) >= t.created_at - interval '1 minute'
         and coalesce(m.txn_time, m.received_at) <= t.expires_at + interval '2 minutes'
       order by coalesce(m.txn_time, m.received_at) for update skip locked) s;
    if ids is null then continue; end if;
    select sum(amount) into total from public.vf_messages where id = any(ids);
    select coalesce(balance, 0) into bal from public.acct_wallets where user_id = t.user_id;
    select coalesce(sum(amount), 0) into day from public.acct_wallet_tx where user_id = t.user_id and kind = 'topup' and created_at > now() - interval '24 hours';
    if coalesce(bal, 0) + total > 50000 or day + total > 20000 or (select status from public.acct_profiles where user_id = t.user_id) <> 'active' then
      update public.acct_topups set status = 'review', note = format('received %s — over a limit or account locked', total) where id = t.id;
      begin perform public.tg_send_web('⚠️ <b>شحن محفظة #' || t.no || ' محتاج مراجعة</b>' || E'\n' || 'وصل ' || total || ' ج من ' || public.tg_esc(coalesce(t.pay_ipa, t.pay_phone)) || ' — فوق الحد أو الحساب موقوف');
      exception when others then null; end;
      continue;
    end if;
    perform public.acct_topup_credit(t, ids, 'system');
    n := n + 1;
  end loop;
  -- 3) requests whose time is up
  update public.acct_topups set status = 'expired' where status = 'pending' and expires_at < now();
  return n;
end $$;

-- ===== Staff side =====
create or replace function public.adm_wallet(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.adm_staff := public.adm_need();
begin
  return jsonb_build_object('balance', coalesce((select balance from public.acct_wallets where user_id = p_user), 0),
    'tx', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'kind', x.kind, 'amount', x.amount, 'after', x.balance_after, 'at', x.created_at, 'ref', x.ref, 'note', x.note, 'by', x.by) order by x.id desc), '[]'::jsonb)
             from (select * from public.acct_wallet_tx where user_id = p_user order by id desc limit 60) x),
    'topups', (select coalesce(jsonb_agg(public.acct_topup_json(t) order by t.created_at desc), '[]'::jsonb) from (select * from public.acct_topups where user_id = p_user order by created_at desc limit 20) t));
end $$;

create or replace function public.adm_wallet_adjust(p_user uuid, p_amount numeric, p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.adm_staff := public.adm_need(true); why text := public.acct_text(p_reason, 200); tid bigint;
begin
  if why is null or length(why) < 3 then return jsonb_build_object('ok', false, 'msg', 'اكتب سبب التعديل'); end if;
  if p_amount is null or p_amount = 0 or abs(p_amount) > 50000 or round(p_amount, 2) <> p_amount then return jsonb_build_object('ok', false, 'msg', 'المبلغ مش صح'); end if;
  if not exists (select 1 from public.acct_profiles where user_id = p_user) then return jsonb_build_object('ok', false, 'msg', 'الحساب مش موجود'); end if;
  begin tid := public.acct_wallet_post(p_user, 'adjust', p_amount, null, why, s.name);
  exception when others then return jsonb_build_object('ok', false, 'msg', case when sqlerrm = 'wallet_insufficient' then 'الرصيد أقل من المبلغ ده' else 'التعديل ما اتسجلش' end); end;
  insert into public.acct_events (user_id, actor, kind, detail) values (p_user, 'admin', 'wallet_adjust', jsonb_build_object('amount', p_amount, 'by', s.name, 'reason', why));
  perform public.adm_note(s.email, 'wallet_adjust', p_user::text, jsonb_build_object('amount', p_amount, 'reason', why));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.adm_topups(p_state text default 'review') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.adm_staff := public.adm_need();
begin
  return (select coalesce(jsonb_agg(public.acct_topup_json(t) || jsonb_build_object('user_id', t.user_id, 'name', p.display_name, 'username', p.username, 'phone', p.phone) order by t.created_at desc), '[]'::jsonb)
          from (select * from public.acct_topups where (p_state = 'all' or status = p_state) order by created_at desc limit 100) t join public.acct_profiles p on p.user_id = t.user_id);
end $$;

-- Owner credits a top-up by hand from one received message (a name-only message, a late one, or one held for review).
create or replace function public.adm_topup_credit(p_id uuid, p_msg bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.adm_staff := public.adm_need(true); t public.acct_topups; m public.vf_messages; total numeric;
begin
  select * into t from public.acct_topups where id = p_id for update;
  if t.id is null or t.status = 'paid' then return jsonb_build_object('ok', false, 'msg', 'الطلب ده مش مستني'); end if;
  select * into m from public.vf_messages where id = p_msg for update;
  if m.id is null or m.kind <> 'in' or not m.parse_ok or m.amount is null then return jsonb_build_object('ok', false, 'msg', 'الرسالة دي مش تحويل وارد'); end if;
  if m.order_id is not null or exists (select 1 from public.sc_vf_claims c where c.msg_id = m.id) or exists (select 1 from public.acct_topup_claims w where w.msg_id = m.id) then
    return jsonb_build_object('ok', false, 'msg', 'التحويل ده اتستخدم قبل كده'); end if;
  begin total := public.acct_topup_credit(t, array[m.id], s.name);
  exception when others then return jsonb_build_object('ok', false, 'msg', case when sqlerrm = 'wallet_over_cap' then 'رصيد العميل هيعدّي 50,000' else 'الشحن ما اتسجلش' end); end;
  perform public.adm_note(s.email, 'topup_credit', t.no::text, jsonb_build_object('amount', total, 'msg', m.id));
  return jsonb_build_object('ok', true, 'amount', total);
end $$;

create or replace function public.adm_wallet_switch(p_on boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.adm_staff := public.adm_need(true);
begin
  insert into public.settings (key, value, updated_at) values ('wallet_enabled', case when p_on then '1' else '0' end, now())
    on conflict (key) do update set value = excluded.value, updated_at = now();
  perform public.adm_note(s.email, case when p_on then 'wallet_on' else 'wallet_off' end, null, null);
  return jsonb_build_object('ok', true, 'on', p_on);
end $$;

do $$
declare f text;
begin
  for f in select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
            and p.proname in ('acct_wallet_tx_frozen','acct_wallet_post','acct_wallet_on','acct_topup_claim_guard','acct_topup_json','acct_wallet','acct_topup_new','acct_topup_cancel',
                              'acct_topup_credit','acct_topup_tick','adm_wallet','adm_wallet_adjust','adm_topups','adm_topup_credit','adm_wallet_switch') loop
    execute 'revoke all on function ' || f || ' from public, anon, authenticated';
  end loop;
  for f in select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
            and p.proname in ('acct_wallet','acct_topup_new','acct_topup_cancel','adm_wallet','adm_wallet_adjust','adm_topups','adm_topup_credit','adm_wallet_switch') loop
    execute 'grant execute on function ' || f || ' to authenticated';
  end loop;
end $$;

select cron.schedule('acct-topup-tick', '15 seconds', 'select public.acct_topup_tick()');
