-- Team roster only. Import real catalog with export-cf2025-sql.mjs.
begin;
insert into public.teams(id,name) values ('00000000-0000-4000-8000-000000000001','HCMUS-DoiTuongThuy rửa hận') on conflict(id) do nothing;
insert into public.team_members(id,team_id,display_name,member_order,role) values ('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001','Nhân',1,'owner') on conflict(id) do nothing;
insert into public.team_members(id,team_id,display_name,member_order,role) values ('00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000001','Hiếu',2,'member') on conflict(id) do nothing;
insert into public.team_members(id,team_id,display_name,member_order,role) values ('00000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000001','Đức',3,'member') on conflict(id) do nothing;
commit;
