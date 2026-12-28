-- =====================================================================
-- برنامج الكنترول — مدرسة عبدالله المنشاوي للتعليم الأساسي
-- مخطط قاعدة البيانات على Supabase (يُلصق مرة واحدة في SQL Editor)
-- =====================================================================

-- 1) جدول المستخدمين والأدوار (مرتبط بتسجيل الدخول في Supabase Auth)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique,                       -- رقم الدخول (01028138022)
  name text not null default '',
  job text default '',
  role text not null default 'viewer' check (role in ('admin','control','system','teacher','viewer')),
  subjects text[] default '{}',               -- المواد المسموحة للمدرس
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2) الإعدادات العامة (صف واحد id = 'settings')
create table if not exists public.settings (
  id text primary key default 'settings',
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  device_id text,
  deleted boolean not null default false
);

-- 3) الفصول
create table if not exists public.classes (
  id text primary key,
  name text not null,
  grade text not null default '',
  capacity int default 30,
  room text default '',
  updated_at timestamptz not null default now(),
  device_id text,
  deleted boolean not null default false
);

-- 4) التلاميذ
create table if not exists public.students (
  id text primary key,
  name text not null,
  national_id text,
  gender text,
  birth_date date,
  religion text,
  enrollment_status text,
  class_id text,
  seat_number int,
  committee_id text,
  secret_code1 text,
  secret_code2 text,
  code text,
  inclusion boolean default false,
  inclusion_type text,
  inclusion_degree text,
  transferred_from text,
  is_transferred boolean default false,
  status text default 'مقيد',
  notes text,
  sequence int,
  updated_at timestamptz not null default now(),
  device_id text,
  deleted boolean not null default false
);
create index if not exists students_class_idx on public.students(class_id);
create index if not exists students_nid_idx on public.students(national_id);
create index if not exists students_updated_idx on public.students(updated_at);

-- 5) المواد
create table if not exists public.subjects (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  device_id text,
  deleted boolean not null default false
);

-- 6) اللجان
create table if not exists public.committees (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  device_id text,
  deleted boolean not null default false
);

-- 7) جدول الامتحانات
create table if not exists public.schedule (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  device_id text,
  deleted boolean not null default false
);

-- 8) الدرجات (الصف الواحد = تلميذ × مادة × فصل دراسي)
create table if not exists public.grades (
  id text primary key,
  student_id text not null,
  subject_id text not null,
  class_id text,
  term text not null,
  monthly numeric, behaviour numeric, homework numeric, weekly numeric,
  year_total numeric,
  practical numeric, activity numeric, absence_days int,
  exam numeric, exam_absent boolean default false,
  clear_ok text[],                            -- علامة «مسح مقصود» بتتبعت من البرنامج بعد تأكيد المستخدم
  updated_at timestamptz not null default now(),
  device_id text,
  deleted boolean not null default false
);
create index if not exists grades_student_idx on public.grades(student_id);
create index if not exists grades_subject_idx on public.grades(subject_id);
create index if not exists grades_term_idx on public.grades(term);
create index if not exists grades_updated_idx on public.grades(updated_at);
-- عمود علامة المسح المقصود — للقواعد اللي اتعملت قبل الحارس (آمن لو موجود)
alter table public.grades add column if not exists clear_ok text[];

-- 9) الأقفال
create table if not exists public.locks (
  id text primary key,
  subject_id text,
  class_id text,
  term text,
  locked boolean default false,
  locked_by text,
  locked_at timestamptz,
  reason text,
  updated_at timestamptz not null default now(),
  device_id text,
  deleted boolean not null default false
);

-- 10) سجل التعديلات
create table if not exists public.audit (
  id text primary key,
  ts timestamptz not null default now(),
  user_name text,
  action text,
  entity text,
  entity_id text,
  detail text,
  before text,
  after text,
  device_id text
);
create index if not exists audit_ts_idx on public.audit(ts desc);

-- 11) النسخ الاحتياطية على السيرفر
create table if not exists public.snapshots (
  id text primary key,
  ts timestamptz not null default now(),
  label text,
  size_bytes bigint,
  storage_path text,
  created_by text
);

-- =====================================================================
-- دوال مساعدة
-- =====================================================================
create or replace function public.my_role()
returns text language sql stable security definer set search_path = public as $$
  select coalesce((select role from public.profiles where id = auth.uid() and active), 'none');
$$;

create or replace function public.my_subjects()
returns text[] language sql stable security definer set search_path = public as $$
  select coalesce((select subjects from public.profiles where id = auth.uid() and active), '{}');
$$;

-- تحديث updated_at تلقائياً عند أي تعديل
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  -- نحتفظ بوقت التعديل اللي جاي من الجهاز (أساس حل التعارض)،
  -- ولو مش موجود أو ماتغيرش نستخدم وقت السيرفر
  if new.updated_at is null or (tg_op = 'UPDATE' and new.updated_at = old.updated_at) then
    new.updated_at = now();
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['settings','classes','students','subjects','committees','schedule','grades','locks']
  loop
    execute format('drop trigger if exists trg_touch_%1$s on public.%1$s', t);
    execute format('create trigger trg_touch_%1$s before insert or update on public.%1$s for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

-- =====================================================================
-- تفعيل RLS
-- =====================================================================
alter table public.profiles   enable row level security;
alter table public.settings   enable row level security;
alter table public.classes    enable row level security;
alter table public.students   enable row level security;
alter table public.subjects   enable row level security;
alter table public.committees enable row level security;
alter table public.schedule   enable row level security;
alter table public.grades     enable row level security;
alter table public.locks      enable row level security;
alter table public.audit      enable row level security;
alter table public.snapshots  enable row level security;

-- profiles: كل مستخدم يقرأ ملفه، ومسئول الحاسب يدير الكل
drop policy if exists profiles_self_read on public.profiles;
create policy profiles_self_read on public.profiles for select using (id = auth.uid() or public.my_role() = 'admin');

drop policy if exists profiles_admin_write on public.profiles;
create policy profiles_admin_write on public.profiles for all using (public.my_role() = 'admin') with check (public.my_role() = 'admin');

-- بيانات مرجعية: الجميع يقرأ، والكتابة لمسئول الحاسب فقط
do $$
declare t text;
begin
  foreach t in array array['settings','classes','subjects','committees','schedule','students','snapshots']
  loop
    execute format('drop policy if exists %1$s_read on public.%1$s', t);
    execute format('create policy %1$s_read on public.%1$s for select using (auth.uid() is not null)', t);
    execute format('drop policy if exists %1$s_write on public.%1$s', t);
    execute format('create policy %1$s_write on public.%1$s for all using (public.my_role() = ''admin'') with check (public.my_role() = ''admin'')', t);
  end loop;
end $$;

-- الدرجات: مسئول الحاسب ورئيس الكنترول يكتبوا أي مادة، المدرس يكتب مواده فقط، والجميع يقرأ
drop policy if exists grades_read on public.grades;
create policy grades_read on public.grades for select using (auth.uid() is not null);

drop policy if exists grades_write on public.grades;
create policy grades_write on public.grades for all
using (
  public.my_role() in ('admin','control','system')
  or (public.my_role() = 'teacher' and subject_id = any(public.my_subjects()))
)
with check (
  public.my_role() in ('admin','control','system')
  or (public.my_role() = 'teacher' and subject_id = any(public.my_subjects()))
);

-- الأقفال: القراءة للجميع، والقفل والفتح لرئيس الكنترول ومسئول الحاسب
drop policy if exists locks_read on public.locks;
create policy locks_read on public.locks for select using (auth.uid() is not null);

drop policy if exists locks_write on public.locks;
create policy locks_write on public.locks for all
using (public.my_role() in ('admin','control','system'))
with check (public.my_role() in ('admin','control','system'));

-- سجل التعديلات: القراءة للجميع، والإضافة من أي مستخدم مسجل (بدون تعديل أو حذف)
drop policy if exists audit_read on public.audit;
create policy audit_read on public.audit for select using (auth.uid() is not null);

drop policy if exists audit_insert on public.audit;
create policy audit_insert on public.audit for insert with check (auth.uid() is not null);

-- =====================================================================
-- مخزن ملفات النسخ الاحتياطية
-- =====================================================================
insert into storage.buckets (id, name, public)
values ('backups', 'backups', false)
on conflict (id) do nothing;

drop policy if exists backups_admin_read on storage.objects;
create policy backups_admin_read on storage.objects for select
using (bucket_id = 'backups' and public.my_role() = 'admin');

drop policy if exists backups_admin_write on storage.objects;
create policy backups_admin_write on storage.objects for insert
with check (bucket_id = 'backups' and public.my_role() = 'admin');

-- =====================================================================
-- إنشاء حساب مسئول الحاسب الأول
-- بعد ما تُعمل الحسابات من Authentication → Users، اربطها بالملف هنا:
-- insert into public.profiles (id, username, name, job, role)
-- values ('<UUID من صفحة Users>', '01028138022', 'باسم رضا', 'مسؤول الحاسب', 'admin')
-- on conflict (id) do update set role = 'admin', active = true;
-- =====================================================================
-- =====================================================================
-- ملحق لازم يُلصق مرة واحدة بعد الملف الأساسي
-- (صلاحيات الوصول + تأكيد الإيميل تلقائياً + أول حساب بياخد دور admin)
-- =====================================================================

-- 1) صلاحيات الوصول للأدوار: RLS هو اللي بيحكم بعد كده، لكن لازم الجدول نفسه يسمح بالوصول
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant select on all tables in schema public to anon;
grant usage, select on all sequences in schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema storage to authenticated;

-- 2) أي حساب جديد يتأكد إيميله تلقائياً (بديل مقفول «Confirm email» من اللوحة)
create or replace function public.autoconfirm_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.email_confirmed_at is null then
    new.email_confirmed_at = now();
  end if;
  return new;
end $$;

drop trigger if exists trg_autoconfirm_user on auth.users;
create trigger trg_autoconfirm_user before insert on auth.users
for each row execute function public.autoconfirm_new_user();

-- 3) أول حساب يتعمل بياخد دور «مسئول الحاسب» تلقائياً، وأي حساب بعده «مشاهد»
--    (بعد كده مسئول الحاسب يعدّل الأدوار من شاشة المستخدمين جوه البرنامج)
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare cnt int;
begin
  select count(*) into cnt from public.profiles;
  insert into public.profiles (id, username, name, role, subjects, active)
  values (
    new.id,
    split_part(coalesce(new.email, ''), '@', 1),
    coalesce(new.raw_user_meta_data->>'name', ''),
    case when cnt = 0 then 'admin' else 'viewer' end,
    '{}',
    true
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();


-- =====================================================================
-- ترقية ٢٠٢٦.١٢.٥٢: دور «رئيس لجنة النظام والمراقبة» (role = 'system')
-- نفس صلاحيات رئيس الكنترول في الرصد والقفل والفتح والطباعة،
-- ومن غير إدارة مستخدمين ولا إعدادات ولا نسخ احتياطي ولا مسح.
-- لو القاعدة متعملة قبل كده، شغّل الأسطر دي مرة واحدة في SQL Editor:
-- =====================================================================
-- alter table public.profiles drop constraint if exists profiles_role_check;
-- alter table public.profiles add constraint profiles_role_check
--   check (role in ('admin','control','system','teacher','viewer'));
-- (سياسات grades و locks بتتحدّث تلقائيًا من الأقسام اللي فوق لما تعيد لصق الملف)

-- =====================================================================
-- حارس المسح على الدرجات — grades_guard_mass_clear
-- بيمنع تفريغ أي درجة موجودة إلا لو البرنامج بعت علامة «مسح مقصود»
-- في العمود clear_ok (البرنامج بيسأل المستخدم الأول، وبيبعت العلامة بعد تأكيده).
-- ولو أكتر من خانة اتفرغت في تحديث واحد بيرفض العملية كلها.
-- آمن لإعادة اللزق: create or replace + drop trigger if exists
-- =====================================================================
create or replace function public.grades_guard_mass_clear()
returns trigger
language plpgsql
as $$
declare
  cols text[] := array['monthly','behaviour','homework','weekly','year_total','practical','activity','absence_days','exam'];
  c text;
  n int := 0;
  o jsonb := to_jsonb(OLD);
  w jsonb := to_jsonb(NEW);
  ok text[] := coalesce(NEW.clear_ok, array[]::text[]);
begin
  if NEW.deleted is true then return NEW; end if;
  foreach c in array cols loop
    if (o ->> c) is not null and (w ->> c) is null then
      if not (c = any(ok)) then
        raise exception 'اترفض مسح درجة موجودة: خانة % — تلميذ % — مادة % — ترم %', c, OLD.student_id, OLD.subject_id, OLD.term
          using hint = 'المسح لازم يكون من البرنامج بعد تأكيد المستخدم.';
      end if;
      n := n + 1;
    end if;
  end loop;
  if n >= 2 then
    raise exception 'اترفض الحفظ: % خانات اتفرغت في تحديث واحد', n;
  end if;
  NEW.clear_ok := null;
  return NEW;
end $$;

drop trigger if exists grades_guard_mass_clear on public.grades;
create trigger grades_guard_mass_clear
before update on public.grades
for each row execute function public.grades_guard_mass_clear();
