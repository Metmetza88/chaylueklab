-- Run under a maintenance role only after owner approves the retention window.
-- Pass cutoff as UTC timestamp via psql -v cutoff=..., after backup and legal-hold review.
begin;
select pg_advisory_xact_lock(7100351);
update express.branches b
set data=jsonb_set(data,'{sales}',(
 select jsonb_agg(case when r ? 'parcel' and (r->>'at')::timestamptz < :'cutoff'::timestamptz
 and (r ? 'returned' or (r ? 'pickup' and (r ? 'settled' or r#>>'{parcel,cod}'='0')))
 then jsonb_set(r,'{parcel}',(r->'parcel')||'{"sender":"—","receiver":"—","senderAddress":"—","address":"—","senderPhone":"—","phone":"—","tracking":""}'::jsonb)
 else r end order by i) from jsonb_array_elements(b.data->'sales') with ordinality as e(r,i)
)) where jsonb_array_length(data->'sales')>0;
update express.requests set data=data||'{"name":"—","contact":"—"}'::jsonb
where data->>'status' in ('complete','rejected') and (data->>'at')::timestamptz < :'cutoff'::timestamptz;
commit;
