// Edge Function `ai` — สรุปรายวันและ chat (Phase 11.1)
// secret ที่ต้องตั้งเอง: ANTHROPIC_API_KEY  (SUPABASE_URL / SERVICE_ROLE_KEY ระบบใส่ให้)
// verify_jwt = false เพราะ pg_cron ไม่มี JWT — ฟังก์ชันตรวจสิทธิ์เองทุกคำขอ
// ห้าม log เนื้อหาข้อมูลผู้ใช้
import Anthropic from 'npm:@anthropic-ai/sdk'
import { createClient } from 'npm:@supabase/supabase-js@2'
import {
  type AiContext,
  type AiResult,
  type ChatMessage,
  cleanMailSummary,
  cleanResult,
  dataBlock,
  MAIL_PROMPT,
  MAIL_SCHEMA,
  mailBlock,
  MODEL,
  parseMessages,
  RESULT_SCHEMA,
  SUMMARY_REQUEST,
  SYSTEM_PROMPT,
} from './logic.ts'
import { cleanImageValues, IMAGE_PROMPT, IMAGE_SCHEMA, type ImageValues, parseImages } from './health.ts'

const ORIGINS = ['https://kl3korawit777-ai.github.io', 'http://localhost:5173']

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
})

class AppError extends Error {
  constructor(public code: string, public status: number) {
    super(code)
  }
}

async function context(user: string): Promise<AiContext> {
  const { data, error } = await db.rpc('ai_context', { p_user: user })
  if (error) throw new AppError('ai_unavailable', 500)
  return data as AiContext
}

async function take(user: string, kind: 'chat' | 'summary' | 'image') {
  const { error } = await db.rpc('ai_take', { p_user: user, p_kind: kind })
  if (error) throw new AppError(error.message === 'ai_limit' ? 'ai_limit' : 'ai_unavailable', error.message === 'ai_limit' ? 429 : 500)
}

/** เรียกโมเดลแบบ structured output แล้วคืนข้อความ JSON */
async function callModel(req: Omit<Anthropic.MessageCreateParamsNonStreaming, 'model' | 'max_tokens'>): Promise<string> {
  if (!Deno.env.get('ANTHROPIC_API_KEY')) throw new AppError('ai_not_configured', 503)
  let response
  try {
    response = await new Anthropic().messages.create({ model: MODEL, max_tokens: 8000, ...req })
  } catch (e) {
    console.error('anthropic', e instanceof Anthropic.APIError ? e.status : 'network')
    throw new AppError('ai_unavailable', 502)
  }
  // refusal / max_tokens / schema ไม่ผ่าน = ไม่ใช้ผล
  if (response.stop_reason !== 'end_turn') {
    console.error('stop_reason', response.stop_reason)
    throw new AppError('ai_unavailable', 502)
  }
  const block = response.content.find((b) => b.type === 'text')
  if (block?.type !== 'text') throw new AppError('ai_unavailable', 502)
  return block.text
}

async function ask(ctx: AiContext, messages: ChatMessage[]): Promise<AiResult> {
  const text = await callModel({
    system: `${SYSTEM_PROMPT}\n\n${dataBlock(ctx)}`,
    messages,
    output_config: { effort: 'low', format: { type: 'json_schema', schema: RESULT_SCHEMA } },
  })
  const result = cleanResult(text, ctx)
  if (!result) throw new AppError('ai_unavailable', 502)
  return result
}

// ภาพถูกส่งต่อให้โมเดลแล้วทิ้ง ไม่บันทึกที่ไหน
async function readImage(images: string[]): Promise<ImageValues> {
  const text = await callModel({
    messages: [
      {
        role: 'user',
        content: [
          ...images.map((data) => ({ type: 'image' as const, source: { type: 'base64' as const, media_type: 'image/jpeg' as const, data } })),
          { type: 'text' as const, text: IMAGE_PROMPT },
        ],
      },
    ],
    output_config: { effort: 'low', format: { type: 'json_schema', schema: IMAGE_SCHEMA } },
  })
  const values = cleanImageValues(text)
  if (!values) throw new AppError('image_unreadable', 422)
  return values
}

// เรียกแยกจากรายงานเควส: ข้อความอีเมลจึงไม่มีผลต่อลำดับหรือข้อเสนอเควส; ล้มเหลว → คงค่าเดิมไว้
async function summarizeMail(mail: AiContext['mail']): Promise<string | null> {
  if (!mail) return ''
  if (!mail.length) return 'ไม่มีอีเมลใน 24 ชั่วโมงล่าสุด'
  try {
    const text = await callModel({
      system: MAIL_PROMPT,
      messages: [{ role: 'user', content: mailBlock(mail) }],
      output_config: { effort: 'low', format: { type: 'json_schema', schema: MAIL_SCHEMA } },
    })
    return cleanMailSummary(text)
  } catch (e) {
    console.error('mail', e instanceof AppError ? e.code : 'error')
    return null
  }
}

async function summarize(user: string): Promise<AiResult> {
  const ctx = await context(user)
  await take(user, 'summary')
  const result = await ask(ctx, [{ role: 'user', content: SUMMARY_REQUEST }])
  const mail = await summarizeMail(ctx.mail)
  const { error } = await db.from('ai_reports').upsert({
    ...(mail === null ? {} : { mail_summary: mail }),
    user_id: user,
    day: ctx.today.day,
    summary: result.text,
    quest_order: result.order,
    suggestions: result.quest_suggestions,
    created_at: new Date().toISOString(),
  })
  if (error) throw new AppError('ai_unavailable', 500)
  return result
}

async function handle(req: Request): Promise<unknown> {
  const body = (await req.json().catch(() => null)) as { mode?: string; messages?: unknown; images?: unknown } | null

  if (body?.mode === 'daily') {
    const { data: ok } = await db.rpc('ai_cron_ok', { p_secret: req.headers.get('x-cron-secret') ?? '' })
    if (ok !== true) throw new AppError('unauthenticated', 401)
    const { data, error } = await db.from('ai_prefs').select('user_id').eq('daily', true).limit(20)
    if (error) throw new AppError('ai_unavailable', 500)
    let done = 0
    for (const row of data) {
      try {
        await summarize(row.user_id as string)
        done++
      } catch (e) {
        console.error('daily', e instanceof AppError ? e.code : 'error')
      }
    }
    return { done, total: data.length }
  }

  const token = req.headers.get('authorization')?.replace(/^Bearer /i, '') ?? ''
  const { data: auth } = await db.auth.getUser(token)
  const user = auth.user?.id
  if (!user) throw new AppError('unauthenticated', 401)

  if (body?.mode === 'summary') return await summarize(user)
  if (body?.mode === 'image') {
    const images = parseImages(body.images)
    if (!images) throw new AppError('invalid_input', 400)
    await take(user, 'image')
    return await readImage(images)
  }
  if (body?.mode === 'chat') {
    const messages = parseMessages(body.messages)
    if (!messages) throw new AppError('invalid_input', 400)
    await take(user, 'chat')
    return await ask(await context(user), messages)
  }
  throw new AppError('invalid_input', 400)
}

Deno.serve(async (req) => {
  const origin = req.headers.get('origin') ?? ''
  const headers = {
    'content-type': 'application/json',
    'access-control-allow-origin': ORIGINS.includes(origin) ? origin : ORIGINS[0],
    'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
    'access-control-allow-methods': 'POST, OPTIONS',
    vary: 'origin',
  }
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers })
  if (req.method !== 'POST') return new Response(JSON.stringify({ error: 'invalid_input' }), { status: 405, headers })
  try {
    return new Response(JSON.stringify(await handle(req)), { headers })
  } catch (e) {
    const err = e instanceof AppError ? e : new AppError('ai_unavailable', 500)
    return new Response(JSON.stringify({ error: err.code }), { status: err.status, headers })
  }
})
