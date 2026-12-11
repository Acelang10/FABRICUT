import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {createHandler} from '../lib/server/api'
import {createMemoryStore} from '../lib/server/store'
import {signSession} from '../lib/auth/session'
import {cutDuration,cutOutcome,cutPage,cutStatusLabel} from '../lib/cuts'
import {jobStoredDone} from '../lib/client/stepper-serial.mjs'
import type {CutRecord} from '../lib/types'

const secret='test-session-secret-value!!'
const body={name:'sleeve.svg',widthMm:120.5,heightMm:80,lengthMm:640.2,feed:200,lines:40,linesDone:0,status:'running',reason:'',startedAt:'2026-12-11T04:00:00.000Z',endedAt:''}

async function setup(){
  const handle=createHandler({store:createMemoryStore(),sessionSecret:()=>secret,project:()=>'fabricut-248b4'})
  const cookie=async(role:'admin'|'customer')=>signSession({sub:role,email:`${role}@example.invalid`,role},secret)
  const tokens={admin:await cookie('admin'),customer:await cookie('customer')}
  const send=(role:'admin'|'customer'|null,method='GET',path='/api/cuts',data?:unknown)=>handle(new Request(`http://localhost${path}`,{
    method,headers:{...(role?{Cookie:`fabricut_session=${tokens[role]}`}:{}),'Content-Type':'application/json'},body:data===undefined?undefined:JSON.stringify(data)}))
  return send
}
const list=async(r:Response)=>(await r.json() as {cuts:CutRecord[]}).cuts

test('cut history is admin only',async()=>{
  const send=await setup(), path=`/api/cuts/${randomUUID()}`
  assert.equal((await send(null)).status,401)
  assert.equal((await send('customer')).status,403)
  assert.equal((await send('customer','PUT',path,body)).status,403)
  assert.deepEqual(await list(await send('admin')),[])
})

test('a cut is saved at the start, completed at the end, and listed newest first',async()=>{
  const send=await setup(), first=randomUUID(), second=randomUUID()
  assert.equal((await send('admin','PUT',`/api/cuts/${first}`,body)).status,200)
  assert.equal((await send('admin','PUT',`/api/cuts/${second}`,{...body,startedAt:'2026-12-11T05:00:00.000Z'})).status,200)
  const done={...body,status:'finished',linesDone:40,endedAt:'2026-12-11T04:03:20.000Z'}
  await send('admin','PUT',`/api/cuts/${first}`,done)
  await send('admin','PUT',`/api/cuts/${first}`,body) // a late start save must not undo the result
  const cuts=await list(await send('admin'))
  assert.deepEqual(cuts.map(c=>[c.id,c.status]),[[second,'running'],[first,'finished']])
  assert.equal(cutDuration(cuts[1]),'3 min 20 s')
})

test('bad cut records are refused',async()=>{
  const send=await setup(), path=`/api/cuts/${randomUUID()}`
  assert.equal((await send('admin','PUT','/api/cuts/not-a-uuid',body)).status,400)
  assert.equal((await send('admin','PUT',path,{...body,feed:0})).status,400)
  assert.equal((await send('admin','PUT',path,{...body,status:'done'})).status,400)
  assert.equal((await send('admin','PUT',path,{...body,extra:1})).status,400)
})

test('cut outcome: finished, STOP, and a board abort',()=>{
  const at=(x:object)=>({state:'idle',job_total_lines:40,job_file_line:40,...x})
  assert.equal(cutOutcome(at({job:'done',job_reason:'end'})).status,'finished')
  assert.equal(cutOutcome(at({job:'aborted',job_reason:'stop',job_file_line:10})).status,'stopped')
  assert.equal(cutOutcome(at({state:'moving',job:'running',job_reason:'',job_file_line:10})).status,'stopped')
  assert.equal(cutOutcome(null).status,'stopped')
  const failed=cutOutcome(at({job:'aborted',job_reason:'soft_limit',job_file_line:10}))
  assert.deepEqual(failed,{status:'failed',reason:'soft_limit',linesDone:10})
  assert.equal(cutStatusLabel({...body,id:'x',...failed},false),'Failed at 25% (outside the limit)')
  assert.equal(cutStatusLabel({...body,id:'x',status:'running'},false),'No result recorded')
})

test('waiting for a cut ends when the board aborts partway, but not while it runs',()=>{
  const st=(x:object)=>({state:'idle',job_total_lines:40,job_file_line:10,job_reason:'',...x}) as never
  assert.equal(jobStoredDone(st({job:'aborted',job_reason:'soft_limit'})),true)
  assert.equal(jobStoredDone(st({job:'running'})),false)
})

test('cut history shows 10 cuts per page',()=>{
  const cuts=Array.from({length:23},(_,i)=>i+1)
  assert.deepEqual(cutPage(cuts,1),{rows:cuts.slice(0,10),page:1,pages:3,first:1,last:10})
  assert.deepEqual(cutPage(cuts,3),{rows:[21,22,23],page:3,pages:3,first:21,last:23})
  assert.equal(cutPage(cuts,9).page,3)
  assert.equal(cutPage(cuts.slice(0,10),1).pages,1)
  assert.deepEqual(cutPage([],1),{rows:[],page:1,pages:1,first:0,last:0})
})
