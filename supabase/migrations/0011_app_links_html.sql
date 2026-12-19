-- 0011_app_links_html.sql  (Phase 9 ต่อ)
-- app_links.url รับเพิ่ม "พาธไฟล์ .html ในโปรเจกต์" รูป apps/ชื่อไฟล์.html (โฟลเดอร์ public/apps/)
-- ยังรับ https:// เหมือนเดิม; ไม่รับ http:, javascript:, file:, ช่องว่าง, "/" เพิ่มเติมหรือ ".." ในพาธ
alter table public.app_links drop constraint app_links_url_check;
alter table public.app_links add constraint app_links_url_check check (
  char_length(url) <= 300
  and (url ~ '^https://[^[:space:]]+$' or url ~ '^apps/[A-Za-z0-9_-][A-Za-z0-9._-]*\.html$')
);
