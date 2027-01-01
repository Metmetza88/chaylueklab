-- Opt-in only in disposable scan tests, after db/001.sql. No new tables.
-- The base audit INSERT policy checks actor identity, not branch membership.
begin;
create unique index satuek_preview_once on express.audit(code,digest)
  where kind='satuek_scan_preview_v1';

create policy satuek_preview_writer on express.audit as restrictive for insert
  to express_runtime with check (
    kind <> 'satuek_scan_preview_v1' or (
      code='STK-01' and actor=express.uid() and exists (
        select 1 from express.members m join express.branches b on b.code=m.code
        where m.actor=express.uid() and m.code=audit.code and m.role in ('Owner','Manager')
          and b.data->>'active'='true'
          and (b.data->>'until')::date >= (now() at time zone 'Asia/Bangkok')::date
      )
    )
  );
commit;
