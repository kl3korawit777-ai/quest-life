import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase as defaultClient } from '../supabase'
import { errorMessage } from './errors'

/** error จาก RPC: code = รหัสใน docs/backend.md §5.0 หรือรหัส Postgres หรือ 'network' */
export class RpcError extends Error {
  readonly code: string
  readonly detail: Record<string, unknown> | undefined
  readonly requestId: string

  constructor(code: string, requestId: string, detail?: Record<string, unknown>) {
    super(errorMessage(code, detail as { balance?: number; cost?: number } | undefined))
    this.name = 'RpcError'
    this.code = code
    this.detail = detail
    this.requestId = requestId
  }
}

export interface CallRpcOptions {
  /** ใช้ request_id เดิม (เช่น ส่งต่อจากครั้งก่อนที่ไม่แน่ใจว่าสำเร็จ) ไม่ระบุ = สร้างใหม่ 1 ตัวต่อ 1 การกด */
  requestId?: string
  client?: Pick<SupabaseClient, 'rpc'>
  /** ฉีดเพื่อทดสอบ */
  sleep?: (ms: number) => Promise<void>
}

export const RETRY_DELAYS_MS = [300, 900, 2000] as const

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

interface RawError {
  message?: string
  code?: string
  details?: string | null
}

function parseDetail(details: string | null | undefined): Record<string, unknown> | undefined {
  if (!details) return undefined
  try {
    const v = JSON.parse(details)
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : undefined
  } catch {
    return undefined
  }
}

/**
 * เรียก mutation RPC (docs/backend.md §5) — ส่ง p_request_id หนึ่งตัวต่อหนึ่งการกด
 * - เน็ตหลุด/5xx → retry ≤ 3 ครั้ง ด้วย request_id **เดิม** (backoff 300/900/2000 ms)
 * - error จากฐานข้อมูล (P0001 = รหัส error ใน MESSAGE) → ไม่ retry โยน RpcError ทันที
 */
export async function callRpc<T = unknown>(
  name: string,
  args: Record<string, unknown> = {},
  options: CallRpcOptions = {},
): Promise<T> {
  const client = options.client ?? defaultClient
  const sleep = options.sleep ?? defaultSleep
  const requestId = options.requestId ?? crypto.randomUUID()

  for (let attempt = 0; ; attempt++) {
    let error: RawError | null = null
    let data: unknown = null
    let status = 0
    try {
      const res = await client.rpc(name, { ...args, p_request_id: requestId })
      error = res.error as RawError | null
      data = res.data
      status = res.status
    } catch (e) {
      error = { message: e instanceof Error ? e.message : String(e), code: '' }
    }

    if (!error) return data as T

    const isNetwork = !error.code
    const isServerDown = status === 502 || status === 503 || status === 504
    if ((isNetwork || isServerDown) && attempt < RETRY_DELAYS_MS.length) {
      await sleep(RETRY_DELAYS_MS[attempt])
      continue
    }

    if (isNetwork) throw new RpcError('network', requestId)
    if (isServerDown) throw new RpcError('service_unavailable', requestId)
    const code = error.code === 'P0001' ? (error.message ?? 'unknown') : error.code!
    throw new RpcError(code, requestId, parseDetail(error.details))
  }
}
