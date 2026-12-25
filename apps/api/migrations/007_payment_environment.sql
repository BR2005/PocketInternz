alter table payment_orders add column test_payment boolean not null default false;
update payment_orders o set test_payment=true where left(o.external_id,6)='local_' or exists(select 1 from certificates c where c.enrollment_id=o.enrollment_id and c.details->>'simulated'='true');
