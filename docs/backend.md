# Quest Life: แบบหลังบ้าน (Supabase / Postgres)

เวอร์ชัน: 2026-12-06 · สถานะ: **อนุมัติแล้ว 2026-12-06** (ยังไม่ implement) · identifier ทั้งหมดเป็นภาษาอังกฤษ
อ้างอิง: แผนหลัก `plans/pending/quest-life-app.md`, ดีไซน์ทุกหน้าในแคนวาส Design "Quest Life"

---

## 0. สรุปการตัดสินใจหลัก

| เรื่อง | ตัดสินใจ | เหตุผลสั้น ๆ |
|---|---|---|
| `-1` ของ quest แบบ count | เพิ่ม log แถวใหม่ `value = -1` (ไม่ลบ log เก่า) | ประวัติครบ, SUM ง่าย, ย้อนรอยได้ |
| Check quest (tick/untick) | ใช้ `log_quest` ด้วย `+1`/`-1` โดยผลรวมของวันต้องอยู่ใน {0,1} | กันกดซ้ำจาก 2 อุปกรณ์แล้วนับเกิน |
| Quest completion เมื่อไม่ถึงเป้าอีก | **DELETE แถว completion** + เพิ่มแถว reversal ใน ledger | `UNIQUE(quest_id, period_key)` ยังใช้ได้ ประวัติเงินอยู่ใน ledger |
| Timer | เขียน log **ตอน stop เท่านั้น** ระหว่างเดิน UI แสดงนาทีที่คำนวณเองจาก `started_at` (ไม่บันทึก) | ไม่มี write ทุกนาที, completion/coins ไม่เด้งกลางทาง (ต่างจาก prototype หน้าวันนี้ที่บวกนาทีสด — ตอน implement ให้ทำตามแบบนี้) |
| Redemptions | **ตารางแยก** `redemptions` | เก็บ snapshot ชื่อ/ราคา เพราะ ledger ไม่มีชื่อรางวัล |
| ลบ task/goal ที่ทำแล้ว | ledger คงเดิม (Coins ที่ได้ยังอยู่) | ลบ task คือ "เลิกเห็นรายการ" ไม่ใช่ "ยกเลิกความสำเร็จ" |
| Idempotency | ตารางกลาง `request_log` เก็บ result jsonb + `args_hash` | ทุก RPC ใช้กลไกเดียวกัน; key เดิมแต่ argument ต่าง = `invalid_input` ไม่คืน result ผิดตัว |
| ลบ log ของ quest | `delete_quest_log` ตรวจผลรวมของวันหลังลบตามกฎเดียวกับ `log_quest` | กัน check quest เป็น −1 / 2 และ count ติดลบ |
| `schedule.kind` | **ห้ามเปลี่ยนหลังสร้าง** (เหมือน `goal_type`; เปลี่ยน `weekdays`/`n` ได้) | `period_key` ของ daily/days กับ weekly ต่างรูปแบบ เปลี่ยนกลางทางแล้ว Coins ซ้ำ |
| Archive quest | trigger ตั้ง `end_date` ให้อัตโนมัติ | ประวัติปฏิทิน/perfect day ไม่เปลี่ยนย้อนหลังเมื่อ archive |
| Lock | `pg_advisory_xact_lock(hashtextextended(user_id::text, 0))` ต่อผู้ใช้ | ไม่บล็อกการแก้ profile/settings |
| Error | `RAISE EXCEPTION` ด้วย `MESSAGE = '<error_code>'` | rollback ทั้ง transaction, supabase-js ได้ `error.message` เป็นรหัส |
| due-ness และ period | คำนวณใน SQL เท่านั้น; client **ไม่มี mirror** | กัน logic drift (ดูหัวข้อ 11) |
| `effective_date` ใน ledger | คอลัมน์ `date` ที่ function ตั้งให้ แถว reversal คัดลอกจากแถวเดิม | ปฏิทิน/สถิติตัดวันถูกแม้ยกเลิกทีหลังหรือเปลี่ยน `day_start` |
| Coins ติดลบ | ได้ (เช่น untick หลังใช้ Coins ไปแล้ว) แต่ redeem ต้อง balance ≥ cost | ผู้ใช้เลือก |
| สำรองข้อมูล | ไม่มี export/import/ลบทั้งหมด | ผู้ใช้เลือก |

---

## 1. Context (การจำแนกและโหลด)

Quest Life เป็น SPA (Vite + React + TS, HashRouter บน GitHub Pages) ไม่มี server เอง "หลังบ้าน" คือ **Supabase Postgres + RLS + Postgres functions เรียกผ่าน PostgREST RPC** ด้วย publishable key เท่านั้น Auth = email+password (ปิด Confirm email)

- **ผู้ใช้จริง 1 คน** บน 2–3 อุปกรณ์ (มือถือ, iPad, PC) บัญชีอื่นที่สมัครเข้ามาแยกข้อมูลด้วย RLS
- **โหลด**: สูงสุดหลักสิบ request/นาที ข้อมูลหลักหมื่นแถวต่อปี ไม่ต้องมี cache, queue, cron หรือ realtime
- **Latency budget**: RPC ทุกตัว < 200 ms (query เดินตาม index ของ `user_id`)
- **Failure model**: ล้มเหลวระดับ request (เน็ตหลุด, JWT หมดอายุ, ข้อมูลเปลี่ยนจากอีกเครื่อง) ไม่มี background job
- **Concurrency**: การเขียนที่แตะ Coins ถูก serialize ต่อผู้ใช้ด้วย advisory lock; แก้แถวธรรมดา (ชื่อ, สี, ตำแหน่งบนกระดาน) = last-write-wins
- **Timezone**: `Asia/Bangkok` ตายตัว (ไม่มี DST) วันเริ่มตาม `settings.day_start`

---

## 2. Data model

### 2.0 หลักการร่วม

- ทุกตารางข้อมูลผู้ใช้มี `user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users ON DELETE CASCADE` client **ไม่ส่ง** `user_id` (column-level GRANT ไม่ให้ INSERT/UPDATE คอลัมน์นี้)
- ตารางที่ถูกอ้างอิงมี `UNIQUE (user_id, id)` เพื่อใช้ **composite FK** `(user_id, x_id) REFERENCES x (user_id, id)` เพราะ FK check ข้าม RLS — ถ้าใช้ FK ธรรมดา ผู้ใช้ A ผูกแถวกับ UUID ของผู้ใช้ B ได้
- `id uuid PK DEFAULT gen_random_uuid()`, `created_at timestamptz NOT NULL DEFAULT now()`, `updated_at` (trigger `app_private.touch_updated_at`) ในตารางที่แก้ได้
- Schema `public` = ตาราง + RPC ที่ client เรียก; schema `app_private` = helper ที่ mutate (lock, award, reverse, recompute) **ไม่ expose ให้ PostgREST** และไม่ GRANT ให้ `authenticated`
- Helper ที่ pure/อ่านอย่างเดียว (`period_day`, `period_key`, `is_due_on`, `is_valid_*`) อยู่ใน `public` เพราะ CHECK และ SECURITY INVOKER ต้องเรียกได้
- Supabase ให้สิทธิ์ default กับ `anon`/`authenticated` บนตารางใหม่ ทุก migration ต้อง `REVOKE ALL ... FROM anon, authenticated, PUBLIC` แล้ว `GRANT` เฉพาะที่ต้องการ และ `REVOKE EXECUTE ON FUNCTION ... FROM PUBLIC, anon`

### 2.1 ตารางและคอลัมน์

**profiles** (Phase 0)

| column | type | constraint |
|---|---|---|
| user_id | uuid | PK, FK→auth.users ON DELETE CASCADE (trigger ใส่ให้) |
| display_name | text | NOT NULL, CHECK length 1..40 |
| settings | jsonb | NOT NULL DEFAULT ค่าเริ่มต้น, `CHECK (public.is_valid_settings(settings))` |
| created_at, updated_at | timestamptz | |

`settings`: `theme` (light|dark|auto), `accent` (`#RRGGBB`), `glass_opacity` (0..1), `difficulty_coins` {easy:5, mid:10, hard:20}, `day_start` ('00:00'|'02:00'|'04:00'|'05:00', default '04:00'), `refund_on_untick` (bool, default true)

Trigger `on_auth_user_created` (AFTER INSERT ON auth.users, SECURITY DEFINER, `search_path=''`) สร้างแถวด้วย `display_name = split_part(email,'@',1)` ต้องเรียบง่ายที่สุด เพราะถ้าพังจะสมัครไม่ได้ ถ้าไม่มี profile ฟังก์ชัน period ใช้ `'04:00'` (`coalesce`)

**categories** (Phase 1)

| column | type | constraint |
|---|---|---|
| id, user_id | uuid | PK / `UNIQUE (user_id, id)` |
| name | text | NOT NULL, CHECK length 1..30 |
| color | text | NOT NULL, CHECK `~ '^#[0-9a-fA-F]{6}$'` |
| sort_order | int | NOT NULL DEFAULT 0 |
| archived_at | timestamptz | NULL |

Index: `UNIQUE (user_id, lower(name)) WHERE archived_at IS NULL`; `(user_id, sort_order) WHERE archived_at IS NULL`

**tasks** (Phase 1)

| column | type | constraint |
|---|---|---|
| id, user_id | | `UNIQUE (user_id, id)` |
| title | text | NOT NULL, CHECK 1..120 |
| notes | text | NULL, CHECK ≤ 2000 |
| category_id | uuid | NULL, composite FK→categories, ON DELETE RESTRICT |
| due_date | date | NULL |
| due_time | time | NULL, CHECK `due_time IS NULL OR due_date IS NOT NULL` |
| difficulty | text | NOT NULL, CHECK in (easy, mid, hard) |
| coins | int | NOT NULL, CHECK 0..1000 (client คำนวณจาก preset แล้วส่งมา) |
| completed_at | timestamptz | NULL (เขียนได้เฉพาะ RPC) |

Index: `(user_id, due_date)` (ไม่ partial — ใช้ทั้งหน้าวันนี้และปฏิทิน); `(user_id, completed_at) WHERE completed_at IS NOT NULL`

**ledger** (Phase 1) append-only

| column | type | constraint |
|---|---|---|
| id, user_id | | `UNIQUE (user_id, id)` |
| coins_delta | int | NOT NULL, CHECK `<> 0` |
| reason | text | NOT NULL, CHECK in (task, quest, reward, goal, adjust) |
| ref_type | text | NULL, CHECK in (task, quest, redemption, goal) |
| ref_id | uuid | NULL, ไม่มี FK (polymorphic; task/goal ลบได้) |
| ref_key | text | NULL (period_key สำหรับ quest) |
| reverses_id | uuid | NULL, **UNIQUE**, composite FK→ledger(user_id,id) |
| effective_date | date | NOT NULL (วันที่ Coins นี้นับ; reversal คัดลอกจากแถวเดิม) |
| client_request_id | uuid | NULL (อ้างอิง/ดีบัก) |
| created_at | timestamptz | |

CHECK เพิ่ม: `reverses_id IS NULL OR reason <> 'adjust'`; `ref_type IS NOT NULL OR reason = 'adjust'`
Index: `(user_id, effective_date) INCLUDE (coins_delta, reason)`; `(user_id) INCLUDE (coins_delta)` (balance แบบ index-only); `(user_id, ref_type, ref_id, ref_key)`

**request_log** (Phase 1) idempotency

| column | type | constraint |
|---|---|---|
| user_id | uuid | NOT NULL |
| client_request_id | uuid | NOT NULL, **PK (user_id, client_request_id)** |
| rpc | text | NOT NULL |
| args_hash | text | NOT NULL (`md5` ของ argument ทั้งหมดยกเว้น `p_request_id`, เรียงเป็น jsonb) |
| result | jsonb | NOT NULL |
| created_at | timestamptz | |

เก็บถาวร (ปริมาณน้อยมาก) ไม่มี cleanup job

**quests** (Phase 2)

| column | type | constraint |
|---|---|---|
| id, user_id | | `UNIQUE (user_id, id)` |
| title | text | NOT NULL, CHECK 1..80 |
| category_id | uuid | NULL, composite FK RESTRICT |
| goal_type | text | NOT NULL, CHECK in (check, count, minutes) **แก้ไม่ได้หลังสร้าง** (ไม่ GRANT UPDATE คอลัมน์นี้) |
| goal_value | int | NOT NULL, CHECK `> 0 AND <= 100000`, CHECK `goal_type <> 'check' OR goal_value = 1` |
| schedule | jsonb | NOT NULL, `CHECK (public.is_valid_schedule(schedule))` |
| coins | int | NOT NULL, CHECK 0..1000 |
| start_date | date | NOT NULL DEFAULT `public.period_day(auth.uid(), now())` |
| end_date | date | NULL, CHECK `end_date IS NULL OR end_date >= start_date - 1` (ดู Archive ด้านล่าง) |
| active | bool | NOT NULL DEFAULT true |
| archived_at | timestamptz | NULL |
| sort_order | int | NOT NULL DEFAULT 0 |

`schedule`: `{"kind":"daily"}` | `{"kind":"days","weekdays":[1,3,5]}` (0=อาทิตย์, ไม่ว่าง, ไม่ซ้ำ, 0..6) | `{"kind":"times_per_week","n":3}` (n 1..7) ตรวจใน `is_valid_schedule` (IMMUTABLE)
**`schedule.kind` แก้ไม่ได้หลังสร้าง**: trigger `BEFORE UPDATE` บน quests ปฏิเสธ (`invalid_input`) ถ้า `new.schedule->>'kind' <> old.schedule->>'kind'`; แก้ `weekdays`/`n` ได้ (ถ้าต้องการเปลี่ยนชนิด ให้ archive แล้วสร้างเควสใหม่)
**Archive ตั้ง `end_date`**: trigger เดียวกัน เมื่อ `archived_at` เปลี่ยนจาก NULL เป็นค่า ให้ตั้ง `end_date = least(coalesce(end_date, e), e)` โดย `d = period_day(user, now())` และ `e = d` ถ้าวันนี้มี log ของเควสนี้แล้ว มิฉะนั้น `e = d − 1` (archive ระหว่างวันโดยยังไม่ได้ทำ → วันนี้ไม่นับเควสนี้ในยอดรวม จึงยังเป็น perfect day ได้) CHECK ของ `end_date` จึงผ่อนเป็น `end_date >= start_date − 1` (กรณีสร้างแล้ว archive ในวันเดียวกันโดยไม่ได้ทำ = ไม่เคยถึงรอบ) ทำให้ `is_due_on` ของวันหลังจากนั้นเป็นเท็จ ส่วนวันก่อนหน้ายังนับตามเดิม (`active = false` คือพักชั่วคราว ไม่แตะ `end_date`; วันที่พักนับเป็น "ไม่ได้ทำ" ในสถิติ — ยอมรับ)
Index: `(user_id) WHERE archived_at IS NULL`

> หมายเหตุดีไซน์: ฟอร์มหน้าเควสให้เปลี่ยน "นับแบบ" ได้ตอนแก้ไข — ตอน implement ให้ล็อกตัวเลือกนี้เมื่อแก้เควสที่มีอยู่แล้ว (เปลี่ยนได้เฉพาะตอนสร้าง)

**quest_logs** (Phase 2)

| column | type | constraint |
|---|---|---|
| id, user_id | | |
| quest_id | uuid | NOT NULL, composite FK→quests RESTRICT |
| log_date | date | NOT NULL (วัน period ตอนเกิดเหตุ; **เก็บค่า ไม่คำนวณซ้ำ**) |
| value | int | NOT NULL, CHECK `value <> 0 AND abs(value) <= 1440` |
| source | text | NOT NULL, CHECK in (timer, manual) |
| started_at, ended_at | timestamptz | NULL; CHECK `source <> 'timer' OR (value > 0 AND started_at IS NOT NULL AND ended_at > started_at)` |
| note | text | NULL, CHECK ≤ 200 |
| client_request_id | uuid | NULL |

Index: `(user_id, log_date) INCLUDE (quest_id, value)`; `(quest_id, log_date)`

**quest_completions** (Phase 2)

| column | type | constraint |
|---|---|---|
| id, user_id | | |
| quest_id | uuid | NOT NULL, composite FK RESTRICT |
| period_key | text | NOT NULL; **`UNIQUE (quest_id, period_key)`** |
| completed_on | date | NOT NULL (วัน period ที่ข้ามเส้น) |
| completed_at | timestamptz | NOT NULL DEFAULT now() |

Index: `(user_id, completed_on)`

**active_timers** (Phase 2)

| column | type | constraint |
|---|---|---|
| user_id | uuid | **PK** (หนึ่งตัวต่อผู้ใช้) |
| quest_id | uuid | NOT NULL, composite FK RESTRICT |
| started_at | timestamptz | NOT NULL DEFAULT now() (เวลาของ server) |

RPC ตรวจว่า quest เป็น `goal_type = 'minutes'`

**rewards** (Phase 3)

| column | type | constraint |
|---|---|---|
| id, user_id | | `UNIQUE (user_id, id)` |
| title | text | NOT NULL, CHECK 1..60 |
| icon_key | text | NOT NULL, CHECK length 1..30 |
| cost | int | NOT NULL, CHECK 1..1000000 |
| type | text | NOT NULL, CHECK in (repeat, once, stock) |
| stock_remaining | int | NULL; `CHECK ((type='repeat' AND stock_remaining IS NULL) OR (type IN ('once','stock') AND stock_remaining >= 0))` |
| archived_at | timestamptz | NULL |

`once` = stock เริ่มที่ 1 ทำให้ `reward_sold_out` ใช้ตรรกะเดียวกับ `stock`

**redemptions** (Phase 3)

| column | type | constraint |
|---|---|---|
| id, user_id | | |
| reward_id | uuid | NOT NULL, composite FK→rewards RESTRICT |
| reward_title, cost | text, int | NOT NULL (snapshot) |
| ledger_id | uuid | NOT NULL, composite FK→ledger, UNIQUE |
| created_at | timestamptz | |

Index: `(user_id, created_at DESC)`

**board_items** (Phase 7)

| column | type | constraint |
|---|---|---|
| id, user_id | | |
| kind | text | NOT NULL, CHECK in (note, sticker) |
| text | text | CHECK `(kind='note' AND text IS NOT NULL AND char_length(text) BETWEEN 1 AND 160) OR (kind='sticker' AND text IS NULL)` |
| color | text | NOT NULL, CHECK in (mint, butter, blush, lilac, peach, sky) |
| sticker_key | text | CHECK `(kind='sticker' AND sticker_key IN ('heart','star','spark','coin','leaf','tulip','cloud','done')) OR (kind='note' AND sticker_key IS NULL)` |
| x_pct, y_pct | numeric(5,2) | NOT NULL, CHECK 0..100 |
| rotation | numeric(5,2) | NOT NULL DEFAULT 0, CHECK -45..45 |
| z | int | NOT NULL DEFAULT 0, CHECK 0..10000 |

Trigger BEFORE INSERT จำกัด ≤ 200 แถวต่อผู้ใช้ (`board_full`) Index: `(user_id)`

**goals** (Phase 8)

| column | type | constraint |
|---|---|---|
| id, user_id | | |
| title | text | NOT NULL, CHECK 1..120 |
| horizon | text | NOT NULL, CHECK in (short, mid, long) |
| due_date | date | NULL |
| bonus_coins | int | NOT NULL DEFAULT 0, CHECK 0..10000 |
| done_at | timestamptz | NULL (เขียนได้เฉพาะ RPC) |

Index: `(user_id, horizon)`

**app_links** (Phase 9 — แอปของฉัน, ไม่เกี่ยวกับ Coins)

| column | type | constraint |
|---|---|---|
| id, user_id | | |
| title | text | NOT NULL, CHECK `char_length(btrim(title)) BETWEEN 1 AND 40` |
| url | text | NOT NULL, CHECK `char_length(url) <= 300 AND url ~ '^https://[^[:space:]]+$'` (กัน `javascript:`/`http:`) |
| icon_key | text | NOT NULL DEFAULT 'globe', CHECK in (globe, chart, card, book, flask, code, star, heart) |
| color | text | NOT NULL, CHECK `~ '^#[0-9A-Fa-f]{6}$'` |
| sort_order | int | NOT NULL DEFAULT 0 |
| created_at, updated_at | timestamptz | `updated_at` ผ่าน `app_private.touch_updated_at` |

**cv_areas / cv_entries** (Phase 10 — CV บันทึกรายสัปดาห์, ไม่เกี่ยวกับ Coins)

| table.column | type | constraint |
|---|---|---|
| cv_areas.id, user_id | | UNIQUE(user_id, id) |
| cv_areas.name | text | CHECK ยาว 1–80 |
| cv_areas.icon_key | text | CHECK in 16 ไอคอน (home, trend, book, activity, wallet, briefcase, users, target, heart, star, code, globe, music, camera, cup, leaf) |
| cv_areas.color | text | CHECK `^(c[1-8]\|#[0-9A-Fa-f]{6})$` |
| cv_areas.goal | text | ≤ 300 |
| cv_areas.hidden, sort_order | boolean, int | |
| cv_areas.metrics | jsonb | array ≤ 12 รายการ, ≤ 4000 ตัวอักษร (`{id,label,unit,agg}`; agg = sum/avg/last) |
| cv_entries.area_id | uuid | FK (user_id, area_id) → cv_areas ON DELETE CASCADE |
| cv_entries.week_start | date | ต้องเป็นวันจันทร์ ช่วง 2000-01-03..2100-12-27 (ฝั่งเว็บคำนวณจากวันที่ที่เลือก) |
| cv_entries.title, note | text | title 1–200, note ≤ 20000 |
| cv_entries.metric_values | jsonb | object ≤ 4000 ตัวอักษร (`{metricId: number}`) |
| cv_entries.tags | text[] | ≤ 20 แท็ก, รวม ≤ 800 ตัวอักษร |
| จำกัดจำนวน | trigger | ด้าน ≤ 20, บันทึก ≤ 5000 → raise `cv_full` |

Trigger BEFORE INSERT จำกัด ≤ 20 แถวต่อผู้ใช้ (`links_full`) Index: `(user_id, sort_order)`

**ai_prefs / ai_reports / ai_usage** (Phase 11.1 — ผู้ช่วย AI)

| คอลัมน์ | ชนิด | กติกา |
|---|---|---|
| ai_prefs.user_id | uuid PK | DEFAULT auth.uid() |
| ai_prefs.daily | boolean | DEFAULT false — เปิดสรุปอัตโนมัติ 12.00 น. |
| ai_reports (user_id, day) | PK | รายงานล่าสุดของวันนั้น (สรุปซ้ำ = ทับ) |
| ai_reports.summary | text | 1–4000 |
| ai_reports.quest_order, suggestions | jsonb | array ≤ 8000 ตัวอักษร |
| ai_usage (user_id, day) | PK | นับ `chat` (≤ 30/วัน), `summary` (≤ 10/วัน) → `ai_limit` |

**health_logs** (Phase 11.2) — PK (user_id, day); `steps` 0–100000, `calories` 0–20000, `exercise_minutes`/`sleep_minutes` 0–1440, `heart_rate` 20–250, `stress` 0–100, `water` 0–50, `energy` 1–5 (ทุกค่าว่างได้), `note` ≤ 1000 (ไม่ส่งให้ AI) ไม่เก็บภาพหน้าจอ
เพิ่ม `ai_prefs.health` (default false) และ `ai_usage.image` (≤ 10/วัน)

**ingest_tokens / mail_items** (Phase 11.3) — `ingest_tokens` (user_id, source='gmail') เก็บ sha256 ของ token; `mail_items` (user_id, thread_id hex) เก็บผู้ส่ง ≤200, หัวข้อ ≤300, เวลา ไม่เก็บเนื้อหา; pg_cron ลบที่เก่ากว่า 7 วัน; เพิ่ม `ai_prefs.mail` (default false)

### 2.2 RLS และสิทธิ์ต่อตาราง

ทุก policy เป็น `TO authenticated` ใช้ `user_id = (select auth.uid())` ทุกตาราง `ENABLE` + `FORCE ROW LEVEL SECURITY` และ `anon` ไม่ได้สิทธิ์อะไรเลย

| ตาราง | SELECT | INSERT | UPDATE | DELETE | หมายเหตุ |
|---|---|---|---|---|---|
| profiles | ✔ | ✘ (trigger) | ✔ เฉพาะ `display_name, settings` | ✘ | column GRANT |
| categories | ✔ | ✔ | ✔ (รวม `archived_at`) | ✘ (archive) | ปุ่มลบในตั้งค่า = archive |
| tasks | ✔ | ✔ ไม่รวม `completed_at` | ✔ ไม่รวม `completed_at` | ✔ | ledger คงอยู่ |
| ledger | ✔ | ✘ | ✘ | ✘ | GRANT SELECT เท่านั้น + trigger กัน UPDATE/DELETE/TRUNCATE |
| request_log | ✘ | ✘ | ✘ | ✘ | ไม่มี GRANT (RLS เปิด ไม่มี policy) |
| quests | ✔ | ✔ | ✔ ไม่รวม `goal_type`; `schedule.kind` ห้ามเปลี่ยน (trigger) | ✘ (archive) | ปุ่ม "ลบเควส" = archive |
| quest_logs | ✔ | ✘ | ✘ | ✘ | ผ่าน `log_quest`/`stop_timer`/`delete_quest_log` |
| quest_completions | ✔ | ✘ | ✘ | ✘ | ผ่าน recompute |
| active_timers | ✔ | ✘ | ✘ | ✘ | ผ่าน start/stop/cancel |
| rewards | ✔ | ✔ | ✔ (รวม `stock_remaining`) | ✘ (archive) | |
| redemptions | ✔ | ✘ | ✘ | ✘ | |
| board_items | ✔ | ✔ | ✔ | ✔ | CRUD ตรง |
| goals | ✔ | ✔ | ✔ ไม่รวม `done_at` | ✔ | ledger คงอยู่ |
| app_links | ✔ | ✔ | ✔ (title, url, icon_key, color, sort_order) | ✔ | CRUD ตรง (Phase 9) |
| cv_areas | ✔ | ✔ | ✔ (name, icon_key, color, goal, hidden, metrics, sort_order) | ✔ | CRUD ตรง (Phase 10) |
| cv_entries | ✔ | ✔ | ✔ (area_id, week_start, title, note, metric_values, tags) | ✔ | CRUD ตรง (Phase 10) |
| ai_prefs | ✔ | ✔ เฉพาะ `daily` | ✔ เฉพาะ `daily` | ✘ | CRUD ตรง (Phase 11.1) |
| ai_reports | ✔ | ✘ | ✘ | ✘ | เขียนโดย Edge Function `ai` (service_role) |
| ai_usage | ✘ | ✘ | ✘ | ✘ | ผ่าน `ai_take` เท่านั้น |
| health_logs | ✔ | ✔ ไม่รวม `user_id` | ✔ ไม่รวม `user_id` | ✔ | CRUD ตรง (Phase 11.2) |
| ingest_tokens | ✔ ไม่รวม `token_hash` | ✘ (`create_ingest_token`) | ✘ | ✔ (เพิกถอน) | Phase 11.3 |
| mail_items | ✔ | ✘ (`ingest_mail`) | ✘ | ✔ | Phase 11.3 |

**Ledger append-only สองชั้น**: (1) ไม่ GRANT INSERT/UPDATE/DELETE ให้ client (2) trigger `BEFORE UPDATE OR DELETE` และ `BEFORE TRUNCATE` raise exception แม้เจ้าของตารางเรียก อนุญาตเฉพาะเมื่อ `current_setting('app.allow_ledger_delete', true) = 'on'` (ไว้ลบ user อย่างจงใจใน SQL editor)

---

## 3. Invariants และจุดบังคับ

| # | Invariant | บังคับที่ |
|---|---|---|
| I1 | ยอด Coins = `SUM(ledger.coins_delta)` ไม่มีคอลัมน์ balance | design |
| I2 | Ledger append-only | REVOKE + trigger |
| I3 | `coins_delta ≠ 0` | CHECK |
| I4 | แถวหนึ่งถูก reverse ได้ครั้งเดียว | `UNIQUE (reverses_id)` |
| I5 | Reversal ตรงข้ามแถวเดิม (delta, user, reason, ref, effective_date) แถวเดิมต้องบวก ห้าม reverse ซ้อน | `app_private.reverse_ledger()` + check_ledger C3/C4 |
| I6 | หนึ่ง completion ต่อ (quest, period) | `UNIQUE (quest_id, period_key)` |
| I7 | มี completion ⇔ ยอด period ถึงเป้า (ณ log ล่าสุด) | `recompute_completion` ใต้ lock + C6 |
| I8 | ต่อ ref (task / quest+period / goal) มีแถวบวกที่ยังไม่ถูก reverse ≤ 1 | function + C2 |
| I9 | `refund_on_untick = true` ⇒ สิ่งที่สำเร็จอยู่มี award ค้างพอดี 1 และที่ไม่สำเร็จมี 0 | function + C1/C5 |
| I10 | Timer ต่อผู้ใช้ ≤ 1 | PK `active_timers.user_id` |
| I11 | ไม่มี reference ข้ามผู้ใช้ | composite FK |
| I12 | Redeem ต้อง balance ≥ cost ณ ตอน redeem; balance ติดลบได้จากการ untick | `redeem_reward` ใต้ lock |
| I13 | stock ไม่ติดลบ และสอดคล้องกับ type | CHECK |
| I14 | ชื่อ category ไม่ซ้ำในหมู่ที่ยังไม่ archive | partial unique index |
| I15 | Check quest: ผลรวมต่อวัน ∈ {0,1}; quest อื่นผลรวมต่อวัน ≥ 0 (ทั้งหลังเพิ่มและหลังลบ log) | `log_quest` + `delete_quest_log` |
| I16 | `log_date` ไม่อยู่ในอนาคตและย้อนหลังไม่เกิน 7 วัน | `log_quest` |
| I17 | quest/category/reward ไม่ถูกลบจริง | ไม่ GRANT DELETE + FK RESTRICT |
| I18 | ลบ task/goal ที่ทำแล้วไม่ทำให้ Coins หาย | ไม่มี FK จาก ledger.ref_id |
| I19 | timer log เป็นบวกและมี started_at/ended_at | CHECK |
| I20 | ขอบเขตค่าของ board_items | CHECK + trigger |
| I21 | ทุกแถว ledger มี `effective_date`; reversal ใช้ค่าเดียวกับแถวเดิม | NOT NULL + C3 |
| I22 | `request_id` เดิมใช้ได้กับ rpc และ argument ชุดเดิมเท่านั้น | `request_log.rpc` + `args_hash` |
| I23 | `schedule.kind` ของ quest ไม่เปลี่ยน; quest ที่ archive มี `end_date` ตั้งไว้ | trigger บน quests |

---

## 4. Period และ day-boundary

### 4.1 ฟังก์ชัน (public, STABLE/IMMUTABLE, `search_path=''`)

- `period_day_pure(p_ts timestamptz, p_day_start time) → date` (IMMUTABLE): `((p_ts AT TIME ZONE 'Asia/Bangkok') - (p_day_start - time '00:00'))::date`
- `period_day(p_user uuid, p_ts timestamptz) → date` (STABLE): อ่าน `settings->>'day_start'` (ไม่มี → '04:00') แล้วเรียก pure
- `period_key_pure(p_day date, p_kind text) → text`: daily/days → `to_char(p_day,'YYYY-MM-DD')`; times_per_week → `to_char(p_day,'IYYY-"W"IW')`
- `period_key(p_user, p_ts, p_kind)` = pure(period_day(...), kind) — ฟังก์ชันเดียวที่ทุก RPC เรียก
- `period_bounds(p_day date, p_kind text) → (date, date)`: daily/days = [d,d]; weekly = `[date_trunc('week', d)::date, +6]` (เริ่มวันจันทร์ ตรงกับ ISO)
- `is_due_on(p_schedule jsonb, p_start date, p_end date, p_day date) → bool` (IMMUTABLE): อยู่ในช่วง start/end และ daily = จริง, days = `extract(dow from p_day)` อยู่ใน weekdays, times_per_week = จริงทุกวัน (เป็นโควตาต่อสัปดาห์)

`log_date` เก็บตอนเกิดเหตุ การเปลี่ยน `day_start` ภายหลัง **ไม่เขียนประวัติใหม่**

### 4.2 ตัวอย่าง (2026-12-06 เป็นวันอาทิตย์)

| เวลาเกิดเหตุ (+07) | day_start | period_day | หมายเหตุ |
|---|---|---|---|
| จ. 2026-12-07 01:30 | 04:00 | **2026-12-06** | นับเป็นของเมื่อวาน (กรณีหลัก — อ่านหนังสือเลยเที่ยงคืน) |
| จ. 2026-12-07 03:59 | 04:00 | 2026-12-06 | |
| จ. 2026-12-07 04:00 | 04:00 | 2026-12-07 | ขอบล่างนับเป็นวันใหม่ |
| จ. 2026-12-07 01:30 | 00:00 | 2026-12-07 | |
| อ. 2026-12-08 01:30 | 02:00 | 2026-12-07 | (01:30 < 02:00) |

| period_day | kind | period_key | อธิบาย |
|---|---|---|---|
| 2026-12-06 (อา.) | times_per_week | `2026-W49` | สัปดาห์ ISO จบวันอาทิตย์ |
| 2026-12-07 (จ.) | times_per_week | `2026-W50` | |
| จ. 2026-12-07 02:00, day_start 04:00 | times_per_week | `2026-W49` | ตีสองคืนวันอาทิตย์ยังเป็นสัปดาห์เดิม |
| 2026-12-31 (พฤ.) และ 2027-01-01 (ศ.) | times_per_week | `2026-W53` | ปี 2026 มี 53 สัปดาห์ ใช้ `IYYY` ไม่ใช่ `YYYY` |
| 2027-01-04 (จ.) | times_per_week | `2027-W01` | |
| 2025-12-29 (จ.) | times_per_week | `2026-W01` | ISO ปี 2026 เริ่มก่อน 1 ม.ค. |

### 4.3 กติกา completion

`recompute_completion(user, quest, day)` ทำงานทุกครั้งที่ log เปลี่ยน (ภายใน lock แล้ว):

1. `key = period_key_pure(day, kind)`, `[lo, hi] = period_bounds(day, kind)`
2. **daily/days**: `met = is_due_on(schedule, start_date, end_date, day) AND SUM(value) ของ log วันนั้น >= goal_value` — วันที่ไม่ถึงรอบ (เกิดได้จาก `stop_timer` ซึ่งไม่ตรวจ `is_due_on`) เก็บ log ไว้แต่ **ไม่สร้าง completion และไม่ให้ Coins**
3. **times_per_week**: "วันที่ผ่าน" = วันที่ `SUM(value) >= goal_value` (เป้าต่อวัน; check = 1) และ `met = จำนวนวันที่ผ่านใน [lo,hi] >= n`
4. เทียบกับแถว completion:
   - met และยังไม่มี → INSERT completion (`completed_on = day`) + award `+quest.coins` (ค่า ณ ตอนนี้)
   - ไม่ met และมีอยู่ → DELETE completion เสมอ; ถ้า `refund_on_untick = true` → reverse แถว award ด้วย, ถ้า `false` → ไม่ reverse (award ค้างอยู่ ขั้น 5 กันได้ซ้ำ) ใช้ setting เดียวกับ task/goal
   - อื่น ๆ → ไม่ทำอะไร (derive จากสถานะ ไม่ใช่จากทิศทางการเปลี่ยน)
5. Award เฉพาะเมื่อไม่มี award ค้างสำหรับ `(quest, key)` — กันได้ Coins ซ้ำเมื่อ untick แล้ว tick ใหม่ในกรณี `refund_on_untick = false`

**ตัวอย่าง minutes quest เป้า 60 นาที (daily)**: `+45` → ยังไม่ถึง; `+15` → 60 ถึง → completion + `+coins`; ลบ log 15 → 45 → ลบ completion + แถว `−coins`; `+20` → 65 ถึงอีกครั้ง → completion ใหม่ + `+coins` ใหม่

**ตัวอย่าง times_per_week n=3, count เป้า 2/วัน, สัปดาห์ `2026-W50`**:
- จ. +2 → ผ่าน 1 วัน; อ. +1 → ยังไม่ผ่าน; อ. +1 → ผ่าน (2 วัน); พฤ. +2 → 3 วัน → completion `completed_on = พฤ.` + coins
- ศ. +2 → 4 วัน ไม่มี Coins เพิ่ม
- ลบ log ของพฤ. → เหลือ 3 วัน (จ., อ., ศ.) → คง completion
- ลบ log ของศ. → เหลือ 2 → ลบ completion + reverse; ส. +2 → 3 อีกครั้ง → completion ใหม่ + award ใหม่

**Perfect day** = มี quest แบบ daily/days ที่ due ≥ 1 และทำครบทุกตัว **ไม่นับ** times_per_week แต่ completion ของ weekly นับใน "เควสครบ" ของวัน `completed_on`

### 4.4 กฎเฉพาะ log

- Check quest: `value ∈ {+1, −1}`; ผลรวมวันหลังเขียนต้อง ∈ {0,1} มิฉะนั้น `already_completed` (tick ซ้ำ) หรือ `not_completed`
- Count/minutes: ผลรวมต่อวันห้ามติดลบ (`invalid_input`); เกินเป้าได้
- Quest ต้องไม่ archived และ `active` (`quest_inactive`) และ `is_due_on` ที่ `log_date` (`not_due`)
- Timer ข้ามเวลา day_start: log ทั้งก้อนลงวัน period ของ `started_at` เช่น เริ่ม 03:50 หยุด 04:20 → 30 นาทีลงวัน**ก่อนหน้า**
- `delete_quest_log`: คำนวณผลรวมของวันนั้น **หลังลบ** แล้วใช้กฎเดียวกับ log ใหม่ — check ต้อง ∈ {0,1} (ลบ `+1` ที่มี `−1` ตามหลังจนเหลือ −1, หรือลบ `−1` จนเหลือ 2 → `invalid_input`), count/minutes ต้อง ≥ 0 ผู้ใช้ต้องลบ log ที่ตามมาก่อน
- `stop_timer` ไม่ตรวจ `active`/`archived`/`is_due_on` ของ quest (เวลาที่ใช้ไปแล้วไม่ควรหาย) แต่ log เข้า quest เดิมตามปกติ และ recompute ตามกติกาข้างบน — ถ้าวันนั้นไม่ถึงรอบ ข้อ 2 ของ 4.3 ทำให้ไม่ได้ completion/Coins (นาทียังนับในสถิติชั่วโมง)

---

## 5. RPC catalog

### 5.0 โครงร่วมของ mutation RPC

`SECURITY DEFINER`, `SET search_path = ''`, `REVOKE EXECUTE ... FROM PUBLIC, anon; GRANT EXECUTE ... TO authenticated`

1. `v_uid := auth.uid()`; null → `unauthenticated` (ห้ามรับ user_id จาก argument)
2. `app_private.lock_user(v_uid)` = `pg_advisory_xact_lock(hashtextextended(v_uid::text, 0))`
3. ค้น `request_log (v_uid, p_request_id)`: มี และ `rpc` กับ `args_hash` ตรง → return `result || {"replayed":true}`; `rpc` หรือ `args_hash` ไม่ตรง → `invalid_input` (ไม่ทำงาน ไม่คืน result เก่า) ขั้น 5 บันทึก `args_hash` ลง `request_log`
4. ตรวจ input แล้วทำงานหลัก
5. INSERT `request_log` ใน transaction เดียวกัน แล้ว return
6. ล้มเหลว = `RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='<code>', DETAIL='<json>'` → rollback ทั้งก้อน **error ไม่ถูก cache** retry ด้วย id เดิมจะประเมินสถานะใหม่

Result: `jsonb {ok:true, replayed:bool, balance:int, ...}`

**ลำดับ argument**: Postgres บังคับให้ argument ที่มี default อยู่ท้าย จึงวาง `p_request_id` ก่อน argument ที่มี default (`log_quest`, `stop_timer`) — client เรียกด้วยชื่อ ลำดับไม่กระทบ signature ทั้งหมดในหัวข้อนี้ล็อกแล้ว

Helpers (`app_private`): `award(user, coins, reason, ref_type, ref_id, ref_key, eff_date, req)` (ข้ามถ้า coins = 0 หรือมี award ค้าง), `reverse_latest(user, ref_type, ref_id, ref_key)`, `balance(user)` ทุกฟังก์ชันมีเวอร์ชัน `*_at(..., p_at timestamptz)` ให้ test ฉีดเวลาได้

**รหัส error**: `unauthenticated`, `not_found` (รวมของผู้ใช้อื่น ไม่แยก), `invalid_input`, `already_completed`, `not_completed`, `insufficient_coins`, `reward_sold_out`, `reward_archived`, `quest_inactive`, `not_due`, `timer_already_running`, `no_active_timer`, `timer_needs_confirm`, `board_full`, `links_full` — client map เป็นข้อความไทย + fallback ทั่วไป

### 5.1 Task

**`complete_task(p_task_id uuid, p_request_id uuid) → jsonb`** · Error: `not_found`, `already_completed`
`SELECT ... FOR UPDATE` → ตรวจ → ตั้ง `completed_at = now()` → `award(t.coins, 'task', eff_date = period_day(now))` → return `{task_id, completed_at, coins_delta, balance}`

**`uncomplete_task(p_task_id, p_request_id)`** · Error: `not_found`, `not_completed`
ตั้ง `completed_at = NULL`; ถ้า `refund_on_untick` → `reverse_latest('task', id)` (จำนวนคือค่าตอน award ไม่ใช่ `tasks.coins` ปัจจุบัน)

### 5.2 Quest log

**`log_quest(p_quest_id uuid, p_value int, p_request_id uuid, p_log_date date default null, p_note text default null) → jsonb`**
Error: `not_found`, `quest_inactive`, `not_due`, `invalid_input`, `already_completed`, `not_completed`
1. โหลด quest; `v_day = coalesce(p_log_date, period_day(v_uid, now()))`; ต้อง `<= วันนี้` และ `>= วันนี้ − 7`
2. ตรวจ active/archived, `is_due_on`, `p_value <> 0`, กฎ 4.4
3. INSERT `quest_logs (source='manual')`
4. `recompute_completion(v_uid, quest, v_day)`
5. return `{log_id, period_key, day_total, completed, completion_change: awarded|reversed|none, coins_delta, balance}`

ปุ่มในหน้าวันนี้: ติ๊ก = `+1`/`−1`, "+1 ข้อ"/"−" = `+1`/`−1`, "+15 นาที" = `+15`

**`delete_quest_log(p_log_id uuid, p_request_id uuid)`**: ลบ log ของตัวเอง (แก้พิมพ์ผิด) แล้ว recompute วันนั้น · Error: `not_found`, `invalid_input` (ผลรวมของวันหลังลบผิดกฎ 4.4 เช่น check เหลือ −1 หรือ 2, count/minutes ติดลบ)
ตรวจผลรวมหลังลบ **ก่อน** DELETE จริง; `log_date` ต้องอยู่ในช่วงเดียวกับ `log_quest` (≤ วันนี้ และ ≥ วันนี้ − 7) เพื่อไม่ให้ประวัติเก่าถูกแก้เงียบ ๆ → มิฉะนั้น `invalid_input`

### 5.3 Timer

**`start_timer(p_quest_id, p_request_id)`** · Error: `not_found`, `quest_inactive`, `invalid_input` (ไม่ใช่ minutes quest), `timer_already_running` (DETAIL `{quest_id, started_at}`)
INSERT `(v_uid, quest, now())` → return `{quest_id, started_at, server_now}` UI คำนวณเวลาจาก `started_at` + `server_now` (ชดเชยนาฬิกาเครื่องเพี้ยน)

**`stop_timer(p_request_id uuid, p_confirm_long bool default false, p_minutes_override int default null)`** · Error: `no_active_timer`, `timer_needs_confirm` (DETAIL `{elapsed_minutes}`), `invalid_input`
`elapsed = floor((now() − started_at)/60s)`; ถ้า > 360 และไม่ confirm และไม่ override → `timer_needs_confirm` (UI ถาม: บันทึกเต็ม / แก้นาที / ทิ้ง); `minutes = coalesce(override, elapsed)`; ถ้า `minutes > 1440` (ลืมปิดเกิน 24 ชม.) → `invalid_input` DETAIL `{elapsed_minutes}` ต้องส่ง `p_minutes_override ≤ 1440` หรือ `cancel_timer` (ไม่มีการ cap เงียบ ๆ และไม่ชน CHECK ของ `quest_logs`); `minutes` ต้อง ∈ 0..1440; DELETE timer; ถ้า ≥ 1 → INSERT log (`source='timer'`, `log_date = period_day(started_at)`) แล้ว recompute; ถ้า 0 → ทิ้ง

**`cancel_timer(p_request_id)`**: ลบ timer ทิ้งโดยไม่ log · `no_active_timer`

### 5.4 Rewards

**`redeem_reward(p_reward_id, p_request_id)`** · ล็อก: user lock + `FOR UPDATE` บน reward
Error: `not_found`, `reward_archived`, `reward_sold_out`, `insufficient_coins` (DETAIL `{balance, cost}`)
1. โหลด reward `FOR UPDATE` 2. archived → error 3. type ≠ repeat และ stock = 0 → `reward_sold_out` 4. `balance < cost` → `insufficient_coins` 5. INSERT ledger `−cost` (reason `reward`, ref `redemption`) 6. INSERT redemptions + snapshot 7. type ≠ repeat → `stock_remaining −= 1` → return `{redemption_id, cost, balance, stock_remaining}`
ตรวจ balance **หลัง** ได้ lock จึงไม่มี race ระหว่างตรวจกับหัก (หน้ารางวัลมีขั้นยืนยันก่อนแลกอยู่แล้ว)

**`get_coin_history(p_limit int default 30, p_before timestamptz default null) → jsonb`** (SECURITY INVOKER, STABLE — เพิ่มเพื่อหน้า "ประวัติ Coins" ในดีไซน์รางวัล) คืน `{earned_total, spent_total, items:[{id, coins_delta, reason, label, effective_date, created_at}]}` เรียง `created_at DESC` (`p_before` ใช้แบ่งหน้า, `p_limit` 1..100) · `label` สร้างใน SQL: task → ชื่องาน (ลบไปแล้ว = "งานที่ลบแล้ว"), quest → ชื่อเควส + "ครบ" / "ยกเลิก", reward → "แลก" + `redemptions.reward_title`, goal → ชื่อเป้าหมาย, adjust → "ปรับยอด" · `earned_total` = SUM ของ delta บวกที่ reason ≠ reward สุทธิหลัง reversal, `spent_total` = SUM |delta| ของ reason reward

### 5.5 Goals

**`complete_goal(p_goal_id, p_request_id)`**: `not_found`, `already_completed`; ตั้ง `done_at = now()`; award `bonus_coins` (reason/ref `goal`) ถ้า > 0
**`uncomplete_goal(p_goal_id, p_request_id)`**: `not_completed`; `done_at = NULL`; ถ้า `refund_on_untick` → `reverse_latest('goal', id)`

### 5.6 Read models (SECURITY INVOKER, STABLE, `search_path=''`)

อ่านภายใต้ RLS และใส่ `WHERE user_id = auth.uid()` ซ้ำเพื่อให้ planner ใช้ index รับ `p_at timestamptz default now()` (ใช้ใน test)

**`get_today(p_at) → jsonb`** (หน้าวันนี้) `{day, server_now, balance, today_gain, timer|null, quests:[...], tasks:{open, done_today}, nearest_reward}`
- `quests`: ไม่ archived, active, `is_due_on(day)` แต่ละตัวมี `progress`, `completed`, (weekly) `week_days_done`, `week_target`, `period_key`
- `tasks.open`: `completed_at IS NULL AND (due_date IS NULL OR due_date <= day + 1)` (ดีไซน์แสดงงานครบกำหนดพรุ่งนี้ด้วย); `done_today`: `period_day(completed_at) = day`
- `today_gain` = SUM ledger บวก reason ≠ reward ที่ `effective_date = day` สุทธิหลัง reversal
- `nearest_reward` = รางวัลที่ยังไม่ archived/ไม่หมด ราคาต่ำสุด ≥ balance หรือราคาต่ำสุด (แถบ "รางวัลที่ใกล้แลกได้")

**`get_month(p_year int, p_month int) → jsonb`** (หน้าปฏิทิน) array ต่อวัน: `{date, quests_completed, quests_total, minutes_logged, coins_earned, items:[{title, color, kind: task|quest, done}]}`
- `quests_total` = quest daily/days ที่ due วันนั้น (generate_series × quests ผ่าน `is_due_on`; รวม quest ที่ archive แล้วด้วย โดยอาศัย `end_date` ที่ trigger ตั้งไว้ จึงไม่หายจากวันเก่า); `quests_completed` = completion ที่ `completed_on = date`
- `minutes_logged` = SUM(value) ของ quest minutes ต่อ `log_date`
- `coins_earned` = SUM(coins_delta) reason ≠ reward ต่อ `effective_date`
- `items` = tasks ที่ `due_date` = วันนั้น (สีตาม category) — ใช้ทั้งจุดสีบนปฏิทินและแผง "งานและเควสของวันนี้"

**`get_stats(p_range text, p_at) → jsonb`** (หน้าสถิติ) `p_range` ∈ `last7|last30|year` มิฉะนั้น `invalid_input`
- ช่วง (ตรงกับดีไซน์): `last7` = 7 วันล่าสุดถึงวันนี้ (7 bucket รายวัน), `last30` = 30 วันล่าสุด (30 bucket รายวัน), `year` = ปีปฏิทินปัจจุบัน (12 bucket รายเดือน)
- `prev_change` = % เทียบช่วงก่อนหน้าที่ยาวเท่ากัน (ข้อความ "+12% จากสัปดาห์ก่อน")
- คืน: `hours` (bucket → ชั่วโมงจาก minutes logs), `hours_by_category`, `completions_count` (เควส + งาน), `coins_earned`, `perfect_days`, `heatmap` (140 วันล่าสุด `{date, level 0..4}`), `top_quests` (ครั้ง, ชั่วโมง, Coins)
- Heatmap level: 0 = ไม่มี log/completion; 1 = มีกิจกรรมแต่ ratio < 0.5 (หรือ total = 0); 2 = 0.5–0.74; 3 = 0.75–0.99; 4 = perfect day
- "ชั่วโมง" นับเฉพาะ quest แบบ minutes; category ที่ archived ยังรวมในสถิติ

**`check_ledger() → table(check_name text, violations bigint, sample jsonb)`** (SECURITY INVOKER)

| ชื่อ | ตรวจ |
|---|---|
| C1 `completion_without_award` | (refund=true) completion ต้องมี award ค้างพอดี 1 ต่อ `(quest, period_key)`; (refund=false) ≥ 1 |
| C2 `double_award` | ref ใดมีแถวบวกค้าง > 1 |
| C3 `bad_reversal` | reversal ที่ delta ≠ −เดิม, คนละ user/reason/ref/effective_date, หรือแถวเดิมไม่บวก |
| C4 `reversal_of_reversal` | reversal ที่ชี้ไปแถวที่เป็น reversal เอง |
| C5 `task_goal_state` | (refund=true) task/goal ที่ done ต้องมี award ค้าง 1, ที่ไม่ done ต้องมี 0 (ข้ามตัวที่ถูกลบ) |
| C6 `completion_state_mismatch` | 60 วันล่าสุด: คำนวณ `met` ใหม่จาก logs เทียบกับการมี completion |
| C7 `redemption_ledger` | redemption ทุกแถวมี ledger `−cost` ตรงกัน และ ledger reason reward ทุกแถวมี redemption |
| C8 `orphan_refs` | ref quest/redemption ที่ไม่มีอยู่ (task/goal ที่ลบไม่นับ) |
| C9 `timer_valid` | timer ที่ quest ไม่ใช่ minutes หรือเก่ากว่า 24 ชม. (คำเตือน) |
| C10 `balance_info` | balance และจำนวนวันที่ติดลบ (ข้อมูล ไม่ใช่ข้อผิด) |

> C1/C5 ตัดสินตาม `refund_on_untick` **ปัจจุบัน** ถ้าผู้ใช้สลับ setting หลังมีข้อมูลแล้ว อาจรายงาน violation ที่เป็นผลจากประวัติเก่า (ไม่ใช่ bug) — ผู้รัน `check_ledger()` ต้องอ่านผลโดยรู้ข้อนี้

---

### 5.7 ผู้ช่วย AI (Phase 11.1)

ฟังก์ชันใน DB เรียกได้เฉพาะ `service_role` (SECURITY DEFINER, `search_path=''`):
- `ai_context(p_user uuid) returns jsonb` — ตั้ง claim แล้วเรียก `get_today()` / `get_stats('last7')` + รายการเควส
- `ai_take(p_user uuid, p_kind text)` — นับโควตา `chat` / `summary`; เกิน → `ai_limit`
- `ai_cron_ok(p_secret text) returns boolean` — ตรวจ secret `ai_cron_secret` ใน Vault

Edge Function `ai` (`supabase/functions/ai/`, `verify_jwt=false` ตรวจสิทธิ์ในโค้ด):
| mode | สิทธิ์ | ผล |
|---|---|---|
| `summary` | JWT ผู้ใช้ | สรุปวันนี้ บันทึกลง `ai_reports` |
| `chat` (`messages[]`) | JWT ผู้ใช้ | `{text, order, quest_suggestions}` ไม่เก็บประวัติ |
| `daily` | header `x-cron-secret` | สรุปให้ผู้ใช้ที่ `ai_prefs.daily` (pg_cron `0 5 * * *` UTC) |
| `image` (`images[]` JPEG base64 1–8 ชิ้น) | JWT ผู้ใช้ | ตัวเลขสุขภาพที่อ่านได้ (ไม่บันทึก ไม่เก็บภาพ); อ่านไม่ได้ → `image_unreadable` |

Error: `{error: code}` — `unauthenticated`, `invalid_input`, `ai_limit`, `ai_unavailable`, `ai_not_configured`
AI ไม่มีสิทธิ์เขียนเควส/Coins: การเปลี่ยนทุกอย่างผู้ใช้กดเอง

---

### 5.8 กล่องจดหมาย (Phase 11.3)
- `create_ingest_token(p_source text) returns text` — authenticated; สร้าง/แทน token คืนค่าจริงครั้งเดียว
- `ingest_mail(p_token text, p_items jsonb) returns int` — service_role; แทนรายการเดิมทั้งชุด (≤ 30) ; token ผิด → `unauthenticated`
- Edge Function `ingest` (`verify_jwt=false`): POST `{items[]}` header `x-ingest-token`, ≤ 64 KB; สคริปต์อยู่ที่ `docs/gmail-apps-script.md`

---

### 5.9 ส่งออกรายงานไป Obsidian
- `export_reports(p_token text) returns jsonb` — service_role; token source `obsidian`; รายงาน 14 วันล่าสุด (migration `0016_obsidian.sql`)
- Edge Function `export` (`verify_jwt=false`): GET header `x-export-token`, อ่านอย่างเดียว; สคริปต์ `scripts/obsidian-sync.ps1`

---

### 5.10 สรุปอีเมล (migration `0017_mail_summary.sql`)
- `mail_items.snippet` (≤ 800) และ `ai_reports.mail_summary`; `ingest_mail` รับ `body` และสูงสุด 50 รายการ (signature เดิม)
- Function `ai` สรุปอีเมลด้วยการเรียกโมเดลแยกจากรายงานเควส เฉพาะเมื่อ `ai_prefs.mail` เปิด

---

## 6. Failure modes

| สถานการณ์ | ตรวจพบ | Client ทำอย่างไร |
|---|---|---|
| เน็ตหลุดระหว่างส่ง (ไม่รู้ว่าสำเร็จไหม) | fetch error/timeout | retry ด้วย `request_id` **เดิม** ≤ 3 ครั้ง; ไม่สำเร็จ → "ไม่แน่ใจว่าบันทึกแล้ว" และ refetch |
| JWT หมดอายุ | 401/`PGRST301` | supabase-js refresh แล้ว retry 1 ครั้ง; refresh ไม่ได้ → หน้า login (เก็บ request_id ที่ค้างไว้) |
| ข้อมูลเปลี่ยนจากอีกเครื่อง | `already_completed` / `not_completed` | ไม่ถือเป็น error: refetch แล้วแสดงสถานะล่าสุดเงียบ ๆ |
| `insufficient_coins` | DETAIL `{balance, cost}` | "Coins ไม่พอ ขาดอีก N" แล้ว refetch |
| `reward_sold_out` / `reward_archived` | รหัส | แสดงข้อความ, refetch รางวัล |
| `timer_already_running` | DETAIL | "มีการจับเวลาอยู่แล้ว (อาจจากอีกเครื่อง)" แล้วสลับไปแสดง timer นั้น |
| `no_active_timer` ตอน stop | รหัส | "หยุดจับเวลาไปแล้ว" แล้ว refetch |
| `timer_needs_confirm` (> 6 ชม.) | DETAIL `{elapsed_minutes}` | ถาม: บันทึกเต็ม / แก้นาที / ทิ้ง; ส่งใหม่ด้วย request_id **ใหม่**; ถ้า `elapsed_minutes > 1440` ไม่มีตัวเลือก "บันทึกเต็ม" (เหลือแก้นาที ≤ 1440 / ทิ้ง) |
| `not_due` / `quest_inactive` | รหัส | refetch today |
| RLS ปฏิเสธ / id ของคนอื่น | `not_found` หรือ 403/`42501` | ข้อความทั่วไป ไม่เปิดเผยข้อมูลบัญชีอื่น |
| CHECK/UNIQUE จาก CRUD ตรง | `23514` → `invalid_input`; `23505` → "ชื่อซ้ำ"; `23503` → "ข้อมูลอ้างอิงไม่ถูกต้อง" | แสดงใต้ช่องกรอก |
| Supabase project ถูก pause (free tier) | network error / 5xx | "บริการยังไม่พร้อม" + ปุ่มลองใหม่; restore ใน dashboard |
| Migration พังกลางทาง | `supabase db push` fail | แต่ละ migration อยู่ใน transaction เดียว ไม่มีการเปลี่ยนที่ทำลายข้อมูล |
| Ledger ไม่สอดคล้อง (bug) | `check_ledger()` > 0 | แก้ด้วยแถว `adjust` ทาง SQL editor (ไม่มี RPC ให้ client) |
| เปลี่ยน `day_start` ระหว่างวัน | — | "วันนี้" เลื่อนทันที log เก่าไม่ย้าย — UI ควรเตือนตอนเปลี่ยน |

---

## 7. Authorization

- **Principal**: ผู้ใช้ที่ login (`authenticated`) เท่านั้น `anon` ไม่มีสิทธิ์ใด ๆ
- **Scope**: แถวที่ `user_id = auth.uid()` เท่านั้น ทุก RPC ใช้ `auth.uid()` เป็นตัวตน ไม่รับ user_id จาก client
- **Enforcement**: (1) RLS ENABLE + FORCE ทุกตาราง (2) column-level GRANT กันแก้ `completed_at`, `done_at`, `goal_type`, `user_id` (3) SECURITY DEFINER + `search_path=''` + ตรวจ `auth.uid()` ทุกตัว; helper ใน `app_private` ไม่ expose (4) composite FK กัน reference ข้ามผู้ใช้
- Client ใช้ publishable key เท่านั้น ห้ามมี `service_role` ใน bundle
- **FORCE RLS กับ SECURITY DEFINER**: `FORCE ROW LEVEL SECURITY` บังคับ policy กับ owner ของตารางด้วย ฟังก์ชัน DEFINER (owner = `postgres`) จะอ่าน/เขียนตารางได้ก็ต่อเมื่อ role นั้นมี `BYPASSRLS` บน Supabase **ห้ามเดา** — ใน `0001`/`0002` ต้องมี test ที่เรียก RPC จริงในฐานะ `authenticated` ใต้ FORCE ถ้า role ไม่ bypass ให้เลือกอย่างใดอย่างหนึ่ง: (ก) ตั้ง owner ของฟังก์ชันเป็น role ที่ `BYPASSRLS` หรือ (ข) เพิ่ม policy ให้ owner role แล้วบันทึกผลที่เลือกไว้ในเอกสารนี้
  - **ผลการตรวจ (Phase 0, 6 ธ.ค. 2569)**: ทดสอบบน Supabase local แล้ว — owner `postgres` มี `BYPASSRLS` ฟังก์ชัน DEFINER ที่ owner เป็น `postgres` อ่านตารางที่ FORCE RLS ได้ครบทุกแถว **เลือกทาง (ก)** โดยไม่ต้องเพิ่ม policy ให้ owner (test: `0001_foundation.test.sql` หัวข้อ 9) ฟังก์ชัน DEFINER ทุกตัวจึงต้อง `WHERE user_id = auth.uid()` เองเสมอ

---

## 8. Idempotence และ concurrency

- **Replay**: mutation RPC ที่ส่ง `p_request_id` ซ้ำคืน result เดิม ไม่ทำซ้ำ (ตรวจ `request_log` ใต้ lock) ledger + state + request_log อยู่ใน transaction เดียว
- **Concurrency**: advisory lock ต่อ user ทุก mutation ที่แตะ ledger/logs/completions/timers; `redeem_reward` เพิ่ม `FOR UPDATE`; CRUD ตรง = last-write-wins
- **Key contract**: ใช้ใน `complete_task`, `uncomplete_task`, `log_quest`, `delete_quest_log`, `start_timer`, `stop_timer`, `cancel_timer`, `redeem_reward`, `complete_goal`, `uncomplete_goal` client สร้าง UUID **หนึ่งตัวต่อหนึ่งการกดปุ่ม** เก็บจนได้ response
- **Cross-store writes**: ไม่มี (ทุกอย่างอยู่ใน Postgres เดียว)

| สถานการณ์ | ผลลัพธ์ |
|---|---|
| กดปุ่มสองครั้งติด (key ต่างกัน) | tick ครั้งที่สอง → `already_completed` (เงียบ); `+1` ของ count นับสองครั้ง จึงให้ UI disable ปุ่มระหว่างรอ response |
| กดครั้งเดียวแต่ retry (key เดิม) | คืน result เดิม ไม่มีแถวซ้ำ |
| สองเครื่อง tick quest เดียวกันพร้อมกัน | lock เรียงลำดับ ตัวที่สอง `already_completed` ไม่มี award ซ้ำ |
| สองเครื่อง redeem พร้อมกัน Coins พอแค่ครั้งเดียว | ตัวแรกชนะ ตัวที่สอง `insufficient_coins` |
| สองเครื่อง start_timer พร้อมกัน | ตัวที่สอง `timer_already_running` |
| สองเครื่อง stop_timer พร้อมกัน | ตัวแรก log ตัวที่สอง `no_active_timer` |
| ลบ log ของวันที่ผ่านมาจนไม่ถึงเป้า | ลบ completion + reversal (ใช้ `effective_date` เดิม) |
| Untick หลังใช้ Coins ไปแล้ว | balance ติดลบได้; redeem ถัดไปถูกปฏิเสธจนกว่ายอดพอ |
| Response เก่ามาถึงทีหลัง | client refetch `get_today` หลังทุก mutation และเมื่อกลับมาที่แท็บ ไม่ patch state จาก response เก่า |

---

## 9. Observability

- **Logs**: Supabase Dashboard (API + Postgres logs) ทุก error มี `MESSAGE = <error_code>` และ DETAIL json (รวม `request_id`); `request_log` เป็น audit trail; client log ลง console พร้อม `rpc`, `error_code`, `request_id`
- **Metrics**: ไม่มี metrics stack ใช้ query ใน SQL editor เมื่อสงสัย
- **Healthcheck**: `check_ledger()` คือ health ของข้อมูล รันใน CI หลังทุก migration กับข้อมูล seed และรันเองใน SQL editor ได้ (หน้าตั้งค่าในดีไซน์ไม่มีปุ่มนี้ — ไม่เพิ่ม)
- **Correlation id**: `request_id` เชื่อม client log, API log และ `request_log`

---

## 10. ลำดับ migration ตาม Phase

ทุก migration additive (CREATE ใหม่ หรือ `CREATE OR REPLACE FUNCTION`) ไม่ drop/rename · **ล็อก signature ของ RPC ตั้งแต่เวอร์ชันแรก** (ชื่อ, ลำดับ, ชนิด, ค่า default ของ argument) — `CREATE OR REPLACE` ที่เปลี่ยน argument จะสร้าง overload ใหม่แทนที่จะแทนของเดิม แล้ว PostgREST ตอบ `PGRST203` (เลือกฟังก์ชันไม่ได้) เช่น `get_today(p_at timestamptz default now())` ต้องมี `p_at` ตั้งแต่ `0002` ถ้าจำเป็นต้องเปลี่ยน signature จริง ให้ `DROP FUNCTION` ตัวเก่าใน migration เดียวกัน (ข้อยกเว้นเดียวของกฎ "ไม่ drop") · ไฟล์ `supabase/migrations/NNNN_name.sql` · test `supabase/tests/*.sql` (pgTAP, `supabase test db`)

Helper ทดสอบสองผู้ใช้: `tests.as_user(uuid)` ตั้ง `set local role authenticated; set local request.jwt.claims = '{"sub":"<uuid>"}'`; `tests.as_service()` เตรียมข้อมูล

| ไฟล์ | Phase | เนื้อหา | ทดสอบ |
|---|---|---|---|
| `0001_foundation.sql` | 0 | schema `app_private`; `touch_updated_at`; `is_valid_settings`; `profiles` + RLS + trigger signup; ฟังก์ชัน period ทั้งชุด; error helper | trigger สร้าง profile; B อ่าน/แก้ profile ของ A ไม่ได้; settings ผิดรูปถูกปฏิเสธ; period vectors (4.2) |
| `0002_tasks_ledger.sql` | 1 | `categories`, `tasks`, `ledger` + trigger append-only, `request_log`, helper lock/award/reverse/balance, `complete_task`, `uncomplete_task`, `get_today` v1, `check_ledger` v1 (C2–C5, C8) | RLS สองผู้ใช้; UPDATE/DELETE/TRUNCATE ledger ล้มเหลว; reversal ซ้ำชน UNIQUE; complete → untick → complete; replay ไม่เพิ่มแถว; `refund_on_untick=false`; ลบ task ที่เสร็จแล้ว ledger คงอยู่; composite FK กัน `category_id` ของคนอื่น |
| `0003_quests.sql` | 2 | `is_valid_schedule`, `is_due_on`, `quests`, `quest_logs`, `quest_completions`, `active_timers`, `recompute_completion`, `log_quest`, `delete_quest_log`, timer RPCs, `get_today` v2, `check_ledger` v2 (C1, C6, C9) | `is_due_on` vectors; crossing ขึ้น/ลง/ขึ้นใหม่; weekly n=3 ตามตัวอย่าง; tick ซ้ำ; ย้อนเกิน 7 วัน/อนาคต; timer: start ซ้ำ, stop ไม่มี, > 6 ชม., ข้าม day_start; direct INSERT เข้า logs/completions/timers ไม่ได้ |
| `0004_rewards.sql` | 3 | `rewards`, `redemptions`, `redeem_reward`, `get_coin_history`, `get_today` v3 (nearest_reward), `check_ledger` v3 (C7) | ไม่พอ; พอดี; stock/once; archived; balance ติดลบแล้ว redeem ถูกปฏิเสธ; replay; concurrency script |
| `0005_month.sql` | 4 | `get_month` | เดือน 28/30/31 วัน; reversal ไม่ย้าย `coins_earned` ข้ามวัน; weekly นับที่ `completed_on` |
| `0006_stats.sql` | 5 | `get_stats` | last7/last30/year; `prev_change`; heatmap 0–4; perfect day ไม่นับ weekly; hours เฉพาะ minutes |
| — | 6 | ไม่มีงานหลังบ้าน (settings อยู่ใน profiles ตั้งแต่ 0001) | — |
| `0007_board.sql` | 7 | `board_items` + CHECK + trigger จำกัด 200 | CHECK ทุกตัว; RLS สองผู้ใช้ |
| `0008_goals.sql` | 8 | `goals`, `complete_goal`, `uncomplete_goal`, `check_ledger` v4 | complete/uncomplete/replay; bonus 0 ไม่สร้าง ledger; ลบ goal ที่เสร็จแล้ว ledger คงอยู่; B เรียกกับ goal ของ A → `not_found` |
| `0009_month_items.sql` | 4 (แก้ภายหลัง) | `get_month` แสดงเฉพาะเควสที่ระบุวัน (signature เดิม) | มีอยู่แล้ว |
| `0010_app_links.sql` | 9 | `app_links` + CHECK + trigger จำกัด 20 + RLS | CHECK url (`http://`, `javascript:`, ช่องว่าง, ยาวเกิน 300 ถูกปฏิเสธ), icon/color, trigger 20 แถว, RLS สองผู้ใช้, `anon` ทำอะไรไม่ได้ |
| `0011_app_links_html.sql` | 9 | ผ่อน CHECK `app_links.url`: รับ `apps/ชื่อ.html` (ไฟล์ใน `public/apps/`) เพิ่มจาก `https://` | `apps/x.html` ผ่าน; `file:`, `..`, โฟลเดอร์ย่อย, `/` นำหน้า, ไม่ใช่ .html, ช่องว่าง, `http:` ถูกปฏิเสธ |
| `0012_cv.sql` | 10 | `cv_areas` + `cv_entries` + CHECK + trigger จำกัด + RLS | week_start ต้องเป็นวันจันทร์, color/icon/metrics CHECK, ลบด้านแล้วบันทึกหายตาม, จำกัดจำนวน (`cv_full`), RLS สองผู้ใช้, FK ข้ามผู้ใช้ไม่ได้ |
| `0013_ai.sql` | 11.1 | `ai_prefs`, `ai_reports`, `ai_usage`, `ai_context`, `ai_take`, `ai_cron_ok`, pg_cron + pg_net | สิทธิ์ service_role เท่านั้น, โควตา, secret ผิด, RLS สองผู้ใช้ |
| `0014_health.sql` | 11.2 | `health_logs`, `ai_prefs.health`, `ai_usage.image`, `ai_take`/`ai_context` (signature เดิม) | ช่วงค่า, ส่งสุขภาพเฉพาะเมื่อเปิดสวิตช์และไม่ส่งโน้ต, โควตาภาพ, RLS สองผู้ใช้ |
| `0015_inbox.sql` | 11.3 | `ingest_tokens`, `mail_items`, `create_ingest_token`, `ingest_mail`, `ai_prefs.mail`, `ai_context` (signature เดิม), pg_cron ลบ 7 วัน | token ผิด/ถูกต้อง, แถวผิดรูปถูกข้าม, อ่าน hash ไม่ได้, RLS สองผู้ใช้ |

Deploy: `supabase db push` หลัง `supabase test db` ผ่านบน local; migration เก็บใน git

**ก่อนเริ่ม Phase 0 (ขั้นตอนใน Supabase dashboard ไม่ใช่ migration)**
1. สร้างบัญชีของตัวเองแล้ว **ปิด signup สาธารณะ** (Authentication → Sign In / Providers → ปิด "Allow new users to sign up") ผู้ใช้ที่มีอยู่ล็อกอินต่อได้ปกติ; ถ้าอนาคตต้องเพิ่มคน ให้เชิญจาก dashboard
2. ทำ backup มือครั้งแรกหลัง Phase 1 และก่อน migration ที่เปลี่ยนข้อมูลทุกครั้ง: `supabase db dump --linked -f backup/YYYY-MM-DD.sql` (schema) และ `supabase db dump --linked --data-only -f backup/YYYY-MM-DD-data.sql` (ข้อมูล) เก็บนอก repo สาธารณะ (ข้อมูลส่วนตัว)
3. ตรวจ owner/`BYPASSRLS` ตามหัวข้อ 7

---

## 11. แผนทดสอบ

**SQL (pgTAP)**
1. `period_day_pure` / `period_key_pure`: ตาราง 4.2 + ขอบ 03:59/04:00 + ปีข้าม ISO (W53 → W01)
2. `is_due_on`: daily, days (weekday 0–6), times_per_week, ก่อน start/หลัง end
3. `recompute_completion`: ขึ้น/ลง/ขึ้นใหม่, weekly ตัวอย่าง 4.3, `refund_on_untick=false` (quest: ลงแล้วไม่ reverse, ขึ้นใหม่ไม่ได้ซ้ำ); `delete_quest_log` ปฏิเสธเมื่อ check เหลือ −1 / 2 และ count ติดลบ; `stop_timer` > 1440 นาที → `invalid_input`; ย้าย `schedule.kind` ถูกปฏิเสธ; archive แล้ววันเก่าใน `get_month` ยังนับ quest นั้น
4. `redeem_reward`: ไม่พอ, พอดี (balance = cost), stock/once, archived, replay
5. Replay: ทุก mutation RPC เรียกซ้ำด้วย key เดียว → แถวเท่าเดิม result เท่ากัน; key เดียวกับ rpc อื่นหรือ argument ต่าง → `invalid_input`
6. `check_ledger()` = 0 หลังทุกชุดทดสอบ และ > 0 เมื่อจงใจทำข้อมูลเสีย
7. RLS: ทุกตาราง × ทุก operation ที่ B พยายามกับข้อมูลของ A และ `anon` ทำอะไรไม่ได้
8. ทุกฟังก์ชัน SECURITY DEFINER มี `search_path=''` ใน `proconfig`
9. FORCE RLS + DEFINER: เรียก RPC ทุกตัวในฐานะ `authenticated` ได้ผลจริง (ไม่ใช่ว่าตารางว่างเพราะ RLS กรอง) และ `anon` เรียกไม่ได้
10. ไม่มีฟังก์ชันชื่อซ้ำใน schema `public` (query `pg_proc` จัดกลุ่มตามชื่อ ต้องได้ 1 ตัวต่อชื่อ) กัน overload / `PGRST203` หลังทุก migration

**Concurrency** (`tests/concurrency.test.ts`, vitest กับ local Supabase): `redeem_reward` 10 ตัวพร้อมกัน Coins พอ 1 ครั้ง → สำเร็จ 1; `start_timer` 5 ตัว → สำเร็จ 1; tick เดียวกัน 5 ตัว → award 1 แถว

**Client (TypeScript)**: ไม่มี mirror ของ due-ness/period (ตัดความเสี่ยง drift ที่ต้นเหตุ) ทดสอบ: map รหัส error → ข้อความไทยครบทุกรหัส, ใช้ `request_id` เดิมเมื่อ retry, refetch หลัง mutation/เมื่อกลับมาที่แท็บ
ถ้าภายหลังต้องมี mirror (เช่น พรีวิวในฟอร์มเควส): เก็บ vector ใน `supabase/tests/vectors/*.json` ให้ vitest และ pgTAP อ่านชุดเดียวกัน

> ผลต่อแผนหลัก: Step 2.1 ในแผนเดิมมี unit test `schedule.ts` ฝั่ง TS — ตามแบบนี้ย้ายไปทดสอบที่ SQL (`is_due_on`) แทน และ `src/lib/game/` ฝั่ง TS เหลือแค่การแสดงผล

---

## 12. ความเสี่ยงและคำถามที่ยังเปิด

**ความเสี่ยง**
- **Free tier**: project ถูก pause เมื่อไม่ใช้นานและไม่มี automatic backup — เลือกแล้วว่าไม่มี export ในแอป จึงต้องพึ่ง `supabase db dump` ด้วยมือตามหัวข้อ 10 (ไม่ทำ = กู้ข้อมูลไม่ได้ถ้า project เสียหาย)
- **Signup เปิด + ไม่ยืนยันอีเมล**: ใครก็สร้างบัญชีได้ กินโควตา free tier และตารางส่วนใหญ่ (tasks, quests, logs, request_log) ไม่มีเพดานแถว การจำกัดแถวกระดานจึงไม่พอ — **ตัดสินใจแล้ว: ปิด signup สาธารณะก่อน Phase 0** (หัวข้อ 10) เพดานแถวเพิ่มเติมเป็นทางเลือกภายหลังถ้าจะเปิดให้คนอื่นใช้
- **Coins ตั้งเองได้จาก client**: `tasks.coins` / `quests.coins` (≤ 1000) เป็นค่าที่ client ส่งมา ค่า `difficulty_coins` ใน settings เป็นแค่ preset ที่ UI ใช้ ไม่ใช่การบังคับ ยอมรับได้เพราะผู้ใช้คนเดียวและ ledger ตรวจย้อนได้ ถ้าเปิดให้คนอื่นใช้ต้องย้ายการคำนวณมาไว้ใน SQL
- **แก้ goal_value / weekdays / n กลาง period**: completion เดิมไม่ถูกเรียกคืน แต่ log ถัดไปจะคำนวณด้วยเป้าใหม่ และ `quests_total` ของวันเก่าในปฏิทินคำนวณจากนิยามปัจจุบัน UI ควรเตือนตอนแก้ (ส่วน `schedule.kind` ล็อกแล้ว; archive ไม่ทำให้วันเก่าเปลี่ยน)
- **ลบ user จาก dashboard**: ติด trigger ledger ต้องตั้ง `app.allow_ledger_delete` ก่อน (จงใจ)
- **SECURITY DEFINER**: เสี่ยงถ้าลืม `search_path=''` — มี test ข้อ 8 ดักไว้

**คำถามที่เคยเปิด — ปิดแล้วทั้งหมด (ผู้ใช้สั่งเริ่ม phase 6 ธ.ค. 2569 = ใช้ตามคำแนะนำ)**
1. ปุ่ม "ยกเลิกการแลกรางวัล" → **ไม่ทำใน v1** กดผิดแก้ด้วยแถว `adjust`; เพิ่ม `undo_redemption` ภายหลังได้โดยไม่เปลี่ยน schema เดิม
2. ย้อนหลังบันทึก log ได้ → **7 วัน**
3. เควสรายสัปดาห์นับใน perfect day → **ไม่นับ**
4. `refund_on_untick = false` = untick แล้วไม่คืน Coins และ tick ใหม่ไม่ได้ Coins ซ้ำ → **ยืนยัน**
5. หยุดจับเวลาเกิน 6 ชม. ให้เลือก "บันทึกเต็ม / แก้นาที / ทิ้ง" (เกิน 24 ชม. ไม่มี "บันทึกเต็ม") → **เก็บไว้**
6. ปิด signup สาธารณะ → **ขั้นตอนก่อน Phase 0** (หัวข้อ 10)
7. `stop_timer` ในวันที่ไม่ถึงรอบ → เก็บ log แต่ไม่ให้ completion/Coins (4.3 ข้อ 2)
8. Archive เควสระหว่างวันโดยยังไม่ได้ทำ → `end_date = เมื่อวาน` (2.1 quests)

**สภาพแวดล้อมพัฒนา (ตัดสินแล้ว)**: Docker Desktop + Supabase local (`npx supabase start`) สำหรับพัฒนาและ `supabase test db`; Supabase project ใหม่แยกจาก Project Hub; โค้ดอยู่ที่ `Downloads\PROJECT612`
