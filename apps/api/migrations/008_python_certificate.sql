alter table programs drop constraint programs_price_check;
update programs set price=0 where slug='python-programming' and code='PY';
alter table programs add constraint programs_price_check check(case when slug='python-programming' and code='PY' then price=0 else price>=100 end);
alter table certificates alter column payment_id drop not null;
alter table certificates add constraint certificate_funding check(payment_id is not null or (credential like 'PIZ-%-PY-%' and coalesce(details->>'freeProgram','')='python-programming'));
