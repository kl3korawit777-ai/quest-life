import { describe, expect, it, vi } from 'vitest'
import { callRpc, RpcError, type CallRpcOptions } from './rpc'

type Call = [string, Record<string, unknown>]
const callsOf = (client: unknown) => (client as { rpc: { mock: { calls: Call[] } } }).rpc.mock.calls

const noSleep = () => Promise.resolve()

function makeClient(responses: Array<{ data?: unknown; error?: unknown; status?: number } | Error>) {
  const rpc = vi.fn()
  for (const r of responses) {
    if (r instanceof Error) rpc.mockRejectedValueOnce(r)
    else rpc.mockResolvedValueOnce({ data: r.data ?? null, error: r.error ?? null, status: r.status ?? 200 })
  }
  return { rpc } as unknown as NonNullable<CallRpcOptions['client']>
}

describe('callRpc', () => {
  it('ส่ง p_request_id (uuid) ไปกับ argument และคืน data', async () => {
    const client = makeClient([{ data: { ok: true, balance: 5 } }])
    const out = await callRpc('complete_task', { p_task_id: 't1' }, { client, sleep: noSleep })
    expect(out).toEqual({ ok: true, balance: 5 })
    const [name, args] = callsOf(client)[0]
    expect(name).toBe('complete_task')
    expect(args.p_task_id).toBe('t1')
    expect(args.p_request_id).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('retry เมื่อเน็ตหลุดด้วย request_id เดิมทุกครั้ง แล้วสำเร็จ', async () => {
    const client = makeClient([
      { error: { message: 'Failed to fetch', code: '' } },
      new TypeError('fetch failed'),
      { data: { ok: true } },
    ])
    const sleep = vi.fn((_ms: number) => Promise.resolve())
    await callRpc('complete_task', {}, { client, sleep })
    const calls = callsOf(client)
    expect(calls).toHaveLength(3)
    expect(new Set(calls.map((c) => c[1].p_request_id)).size).toBe(1)
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([300, 900])
  })

  it('retry ได้ไม่เกิน 3 ครั้ง (เรียกรวม 4 ครั้ง) แล้วโยน network', async () => {
    const down = { error: { message: 'Failed to fetch', code: '' } }
    const client = makeClient([down, down, down, down])
    const sleep = vi.fn((_ms: number) => Promise.resolve())
    await expect(callRpc('x', {}, { client, sleep })).rejects.toMatchObject({ code: 'network' })
    expect(callsOf(client)).toHaveLength(4)
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([300, 900, 2000])
  })

  it('ไม่ retry เมื่อได้รหัส error จากฐานข้อมูล (P0001) และอ่านรหัสจาก message + DETAIL', async () => {
    const client = makeClient([
      { error: { code: 'P0001', message: 'insufficient_coins', details: '{"balance":10,"cost":30}' }, status: 400 },
    ])
    const sleep = vi.fn((_ms: number) => Promise.resolve())
    const err = await callRpc('redeem_reward', {}, { client, sleep }).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(RpcError)
    expect((err as RpcError).code).toBe('insufficient_coins')
    expect((err as RpcError).detail).toEqual({ balance: 10, cost: 30 })
    expect((err as RpcError).message).toBe('Coins ไม่พอ ขาดอีก 20')
    expect(callsOf(client)).toHaveLength(1)
    expect(sleep).not.toHaveBeenCalled()
  })

  it('รหัส Postgres อื่น (เช่น 23514) ใช้ code นั้น ไม่ retry', async () => {
    const client = makeClient([{ error: { code: '23514', message: 'check violation' }, status: 400 }])
    await expect(callRpc('x', {}, { client, sleep: noSleep })).rejects.toMatchObject({ code: '23514' })
    expect(callsOf(client)).toHaveLength(1)
  })

  it('ใช้ requestId ที่ส่งมา (ส่งต่อจากครั้งก่อน)', async () => {
    const client = makeClient([{ data: 1 }])
    await callRpc('x', {}, { client, sleep: noSleep, requestId: 'fixed-id' })
    expect(callsOf(client)[0][1].p_request_id).toBe('fixed-id')
  })

  it('สร้าง request_id ใหม่ต่อการกดแต่ละครั้ง', async () => {
    const client = makeClient([{ data: 1 }, { data: 1 }])
    await callRpc('x', {}, { client, sleep: noSleep })
    await callRpc('x', {}, { client, sleep: noSleep })
    const ids = callsOf(client).map((c) => c[1].p_request_id)
    expect(ids[0]).not.toBe(ids[1])
  })
})
