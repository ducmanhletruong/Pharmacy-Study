import {
  loadMaintenanceEnv,
  getMaintenancePool,
  closeMaintenance,
} from '../../packages/db/src/maintenance'
import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { DEV_USER_ID, getPool, closeDb } from '../../packages/db/src/client'
import { getAttempt } from '../../packages/db/src/practice'
import {
  attemptSchema,
  feedbackSchema,
  resultSchema,
  subjectSchema,
} from '../../packages/api-contract/src'
import { assertAuthMode } from '../../apps/web/src/config'
import { GET as list } from '../../apps/web/src/app/api/v1/subjects/route'
import { GET as tree } from '../../apps/web/src/app/api/v1/subjects/[code]/topics/route'
import { POST as create } from '../../apps/web/src/app/api/v1/attempts/route'
import { GET as read } from '../../apps/web/src/app/api/v1/attempts/[id]/route'
import { PUT as answer } from '../../apps/web/src/app/api/v1/attempts/[id]/items/[position]/route'
import { POST as submit } from '../../apps/web/src/app/api/v1/attempts/[id]/submit/route'

loadMaintenanceEnv()
const ids: string[] = []
const origin = 'http://localhost:3000'
const context = (id: string) => ({ params: Promise.resolve({ id }) })
function req(
  path: string,
  method = 'GET',
  body?: unknown,
  key = randomUUID(),
  requestOrigin = origin,
) {
  return new Request(origin + '/api/v1' + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Origin: requestOrigin,
      'Idempotency-Key': key,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
}
async function newAttempt(key = randomUUID(), extra = {}) {
  const response = await create(
    req(
      '/attempts',
      'POST',
      { subject: 'synthetic', mode: 'practice', count: 10, ...extra },
      key,
    ),
  )
  const value = await response.json()
  if (response.ok) ids.push(value.id)
  return { response, value }
}
beforeAll(() => {
  // This suite explicitly verifies the local loopback/Host fallback.
  delete process.env.APP_ORIGIN
  process.env.RATE_LIMIT_ATTEMPT_CREATE = '10000'
  process.env.RATE_LIMIT_ITEM_WRITE = '10000'
  process.env.AUTH_MODE = 'dev'
})
afterAll(async () => {
  await getMaintenancePool().query(
    'DELETE FROM attempt_items WHERE attempt_id=ANY($1::uuid[])',
    [ids],
  )
  await getMaintenancePool().query(
    'DELETE FROM attempts WHERE id=ANY($1::uuid[])',
    [ids],
  )
  await closeDb()
  await closeMaintenance()
})
test('contracts API-01/02 expose subject counts and a topic tree', async () => {
  const response = await list(req('/subjects'))
  expect(response.status).toBe(200)
  const data = await response.json()
  expect(
    subjectSchema.parse(
      data.items.find((item: { code: string }) => item.code === 'synthetic'),
    ).question_count,
  ).toBe(10)
  const topics = await tree(req('/subjects/synthetic/topics'), {
    params: Promise.resolve({ code: 'synthetic' }),
  })
  const nodes = (await topics.json()).items
  expect(nodes[0].children).toHaveLength(2)
  const parent = await newAttempt(randomUUID(), { topic_ids: [nodes[0].id] })
  expect(parent.response.status).toBe(201)
})
test('an older autosave arriving after the latest choice cannot overwrite it', async () => {
  const { value } = await newAttempt()
  const id = attemptSchema.parse(value).id
  const path = `/attempts/${id}/items/1`
  const save = async (choice: string, version: string | null) =>
    (
      await answer(
        req(path, 'PUT', {
          answer: choice,
          defer_feedback: true,
          expected_answer_version: version,
        }),
        { params: Promise.resolve({ id, position: '1' }) },
      )
    ).json()
  const current = await save('D', null)
  expect(current).toEqual({ saved: true, answer_version: expect.any(String) })
  expect(await save('A', null)).toEqual({
    saved: false,
    answer_version: current.answer_version,
  })
  expect(await save('D', null)).toEqual(current)
  const loaded = await read(req(`/attempts/${id}`), context(id))
  expect(attemptSchema.parse(await loaded.json()).items[0]?.answer).toBe('D')
})
test('API-03/04 redact answers and replay concurrent creates without duplicates', async () => {
  const key = randomUUID()
  const [first, second] = await Promise.all([newAttempt(key), newAttempt(key)])
  expect([first.response.status, second.response.status].sort()).toEqual([
    200, 201,
  ])
  expect(first.value.id).toBe(second.value.id)
  expect([
    first.response.headers.get('Idempotent-Replay'),
    second.response.headers.get('Idempotent-Replay'),
  ]).toContain('true')
  expect(attemptSchema.parse(first.value).items).toHaveLength(10)
  expect(JSON.stringify(first.value)).not.toMatch(
    /is_correct|correct_answer|explanation|sources/,
  )
  const replay = await read(
    req(`/attempts/${first.value.id}`),
    context(first.value.id),
  )
  expect(await replay.json()).toEqual(first.value)
  const equivalent = await newAttempt(key, { topic_ids: [] })
  expect(equivalent.response.status).toBe(200)
  expect(equivalent.value.id).toBe(first.value.id)
  const mismatch = await newAttempt(key, { count: 5 })
  expect(mismatch.response.status).toBe(422)
  expect(mismatch.value.error.code).toBe('idempotency_key_mismatch')
})
test('rejects unavailable banks, unsupported modes and unknown topics before writing attempts', async () => {
  expect(
    (await newAttempt(randomUUID(), { difficulty: 3 })).response.status,
  ).toBe(422)
  expect(
    (await newAttempt(randomUUID(), { mode: 'mock' })).response.status,
  ).toBe(400)
  expect(
    (await newAttempt(randomUUID(), { topic_ids: [randomUUID()] })).response
      .status,
  ).toBe(400)
  expect(
    (
      await create(
        req(
          '/attempts',
          'POST',
          { subject: 'synthetic', mode: 'practice' },
          '',
        ),
      )
    ).status,
  ).toBe(400)
})
test('API-05 is owner-scoped, checks Origin and rejects invalid answers and positions', async () => {
  const { value: attempt } = await newAttempt()
  await expect(getAttempt(attempt.id, randomUUID())).rejects.toMatchObject({
    status: 404,
  })
  const ctx = { params: Promise.resolve({ id: attempt.id, position: '1' }) }
  expect(
    (
      await answer(
        req(
          '/items/1',
          'PUT',
          { answer: 'A' },
          randomUUID(),
          'https://untrusted.invalid',
        ),
        ctx,
      )
    ).status,
  ).toBe(403)
  expect(
    (await answer(req('/items/1', 'PUT', { answer: 'E' }), ctx)).status,
  ).toBe(400)
  expect(
    (
      await answer(req('/items/0', 'PUT', { answer: 'A' }), {
        params: Promise.resolve({ id: attempt.id, position: '0' }),
      })
    ).status,
  ).toBe(400)
  expect(
    (
      await answer(req('/items/99', 'PUT', { answer: 'A' }), {
        params: Promise.resolve({ id: attempt.id, position: '99' }),
      })
    ).status,
  ).toBe(404)
  const noOrigin = new Request(origin + '/api/v1/items/1', {
    method: 'PUT',
    body: JSON.stringify({ answer: 'A' }),
  })
  expect((await answer(noOrigin, ctx)).status).toBe(403)
  const normalized = new Request('http://0.0.0.0:3000/api/v1/items/1', {
    method: 'PUT',
    headers: { Host: '127.0.0.1:3000', Origin: 'http://127.0.0.1:3000' },
    body: JSON.stringify({ answer: 'A' }),
  })
  expect((await answer(normalized, ctx)).status).toBe(200)
  const rebinding = new Request('http://0.0.0.0:3000/api/v1/items/1', {
    method: 'PUT',
    headers: {
      Host: 'untrusted.invalid:3000',
      Origin: 'http://untrusted.invalid:3000',
    },
    body: JSON.stringify({ answer: 'A' }),
  })
  expect((await answer(rebinding, ctx)).status).toBe(403)
})
test('API-05/06 grade the pinned revision, serialize competing answers and freeze submitted attempts', async () => {
  const { value: attempt } = await newAttempt()
  const item = attempt.items[0]
  const revision = await getPool().query(
    'SELECT label FROM question_choices WHERE revision_id=$1 AND is_correct',
    [item.revision_id],
  )
  const correct = revision.rows[0].label
  const ctx = { params: Promise.resolve({ id: attempt.id, position: '1' }) }
  const [a, b] = await Promise.all([
    answer(req('/items/1', 'PUT', { answer: correct }), ctx),
    answer(
      req('/items/1', 'PUT', { answer: correct === 'A' ? 'B' : 'A' }),
      ctx,
    ),
  ])
  expect([a.status, b.status].sort()).toEqual([200, 422])
  const feedback = feedbackSchema.parse(await (a.ok ? a : b).json())
  const saved = await getAttempt(attempt.id, DEV_USER_ID)
  const repeated = await answer(
    req('/items/1', 'PUT', { answer: saved.items[0]!.answer }),
    ctx,
  )
  expect(feedbackSchema.parse(await repeated.json())).toEqual(feedback)
  const result = resultSchema.parse(
    await (await submit(req('/submit', 'POST'), context(attempt.id))).json(),
  )
  expect(result.total).toBe(10)
  expect(result.unanswered).toBe(9)
  expect(result.score).toBe(result.correct)
  expect(result.by_topic.reduce((sum, topic) => sum + topic.total, 0)).toBe(10)
  expect(
    await (await submit(req('/submit', 'POST'), context(attempt.id))).json(),
  ).toEqual(result)
  expect(
    (
      await answer(req('/items/2', 'PUT', { answer: 'A' }), {
        params: Promise.resolve({ id: attempt.id, position: '2' }),
      })
    ).status,
  ).toBe(422)
  const publicAttempt = await getAttempt(attempt.id, DEV_USER_ID)
  expect(publicAttempt.status).toBe('submitted')
  expect(JSON.stringify(publicAttempt)).not.toMatch(
    /is_correct|correct_answer|explanation|sources/,
  )
})
test('attempts remain attached to the original revision if current revision changes', async () => {
  const { value: attempt } = await newAttempt(randomUUID(), { count: 1 })
  const item = attempt.items[0],
    rid = randomUUID()
  const client = await getMaintenancePool().connect()
  try {
    await client.query('BEGIN')
    await client.query(
      "INSERT INTO question_revisions(id,question_id,rev_no,stem,explanation,content_hash,created_by) VALUES($1,$2,999,'temporary revision','test-only',$3,$4)",
      [rid, item.question_id, randomUUID(), DEV_USER_ID],
    )
    for (const label of ['A', 'B', 'C', 'D'])
      await client.query(
        'INSERT INTO question_choices(revision_id,label,text,is_correct) VALUES($1,$2,$3,$4)',
        [rid, label, `temporary ${label}`, label === 'A'],
      )
    await client.query(
      `INSERT INTO question_sources(revision_id,source_id,locator)
       SELECT $1, source_id, locator FROM question_sources WHERE revision_id=$2`,
      [rid, item.revision_id],
    )
    await client.query(
      'UPDATE questions SET current_revision_id=$1 WHERE id=$2',
      [rid, item.question_id],
    )
    await client.query('SET CONSTRAINTS ALL IMMEDIATE')
    const current = await client.query(
      'SELECT current_revision_id FROM questions WHERE id=$1',
      [item.question_id],
    )
    expect(current.rows[0].current_revision_id).toBe(rid)
    const after = (await getAttempt(attempt.id, DEV_USER_ID, client)).items[0]!
    expect(after.revision_id).toBe(item.revision_id)
    expect(after.stem).toBe(item.stem)
  } finally {
    await client.query('ROLLBACK')
    client.release()
  }
})
test('dev identity is unavailable without dev mode and production rejects its configuration', async () => {
  process.env.AUTH_MODE = 'disabled'
  try {
    expect((await list(req('/subjects'))).status).toBe(401)
  } finally {
    process.env.AUTH_MODE = 'dev'
  }
  expect(() =>
    assertAuthMode({ AUTH_MODE: 'dev', NODE_ENV: 'production' }),
  ).toThrow(/forbidden/)
  expect(() =>
    assertAuthMode({
      AUTH_MODE: 'disabled',
      NODE_ENV: 'production',
      APP_ORIGIN: 'https://study.example.invalid',
    }),
  ).not.toThrow()
})

test('readAttempt fetches items and ordered public choices in one query for 1 and 10 items', async () => {
  for (const count of [1, 10]) {
    const { value: attempt } = await newAttempt(randomUUID(), { count })
    const client = await getPool().connect(),
      calls: string[] = []
    try {
      await client.query('BEGIN')
      const db = {
        query: ((...args: unknown[]) => {
          calls.push(String(args[0]))
          return Reflect.apply(client.query, client, args)
        }) as typeof client.query,
      }
      const result = await getAttempt(attempt.id, DEV_USER_ID, db)
      expect(
        calls.filter((sql) => !/account_rows|pharmacy\.account_id/.test(sql)),
      ).toHaveLength(3)
      expect(
        calls.filter((sql) => sql.includes('FROM attempt_items')),
      ).toHaveLength(1)
      expect(result.items).toHaveLength(count)
      for (const item of result.items)
        expect(item.choices.map((c) => c.label)).toEqual(['A', 'B', 'C', 'D'])
      expect(JSON.stringify(result)).not.toMatch(
        /is_correct|correct_answer|explanation|sources/,
      )
    } finally {
      await client.query('ROLLBACK')
      client.release()
    }
  }
})
test('partial and unanswered submissions keep all ten questions in the denominator', async () => {
  for (const answered of [3, 0]) {
    const { value: attempt } = await newAttempt()
    for (let index = 0; index < answered; index++) {
      const item = attempt.items[index],
        correct = await getPool().query(
          'SELECT label FROM question_choices WHERE revision_id=$1 AND is_correct',
          [item.revision_id],
        )
      const label = correct.rows[0].label
      const response = await answer(
        req('/items', 'PUT', {
          answer: index < 2 ? label : label === 'A' ? 'B' : 'A',
        }),
        {
          params: Promise.resolve({
            id: attempt.id,
            position: String(index + 1),
          }),
        },
      )
      expect(response.status).toBe(200)
    }
    const response = await submit(req('/submit', 'POST'), context(attempt.id))
    expect(response.status).toBe(200)
    expect(resultSchema.parse(await response.json())).toMatchObject({
      total: 10,
      correct: answered ? 2 : 0,
      unanswered: 10 - answered,
      score: answered ? 2 : 0,
    })
  }
})
test('invalid counts, unavailable banks and oversized bodies never insert attempts', async () => {
  const before = await getPool().query(
    'SELECT count(*)::int n FROM attempts WHERE user_id=$1',
    [DEV_USER_ID],
  )
  for (const count of [0, 21]) {
    const result = await newAttempt(randomUUID(), { count })
    expect(result.response.status).toBe(400)
    expect(result.value.error.code).toBe('validation_failed')
  }
  for (const filter of [{ difficulty: 3 }, { count: 20 }]) {
    const unavailable = await newAttempt(randomUUID(), filter)
    expect(unavailable.response.status).toBe(422)
    expect(unavailable.value.error.code).toBe('insufficient_questions')
  }
  const large = await create(
    req('/attempts', 'POST', { padding: 'x'.repeat(17000) }),
  )
  expect(large.status).toBe(413)
  expect((await large.json()).error.code).toBe('payload_too_large')
  const after = await getPool().query(
    'SELECT count(*)::int n FROM attempts WHERE user_id=$1',
    [DEV_USER_ID],
  )
  expect(after.rows[0].n).toBe(before.rows[0].n)
})
