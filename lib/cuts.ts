import type {CutRecord,CutStatus} from './types'

interface JobStatus {state?:string;job?:string;job_reason?:string;job_total_lines?:number;job_file_line?:number}

/** How a stored cut ended, from the last status the board sent. */
export function cutOutcome(status:JobStatus|null):{status:Exclude<CutStatus,'running'>;reason:string;linesDone:number}{
  const linesDone=Number(status?.job_file_line)||0
  const total=Number(status?.job_total_lines)||0
  const job=status?.job||'', reason=status?.job_reason||''
  if(reason==='stop') return {status:'stopped',reason,linesDone}
  if(job==='aborted'||reason==='aborted') return {status:'failed',reason:reason||'aborted',linesDone}
  if(status?.state==='idle'&&total>0&&linesDone>=total&&job!=='running') return {status:'finished',reason:'',linesDone}
  // STOP ends the wait before the board has reported that the job is over.
  return {status:'stopped',reason:'stop',linesDone}
}

const FAIL_REASONS:Record<string,string>={soft_limit:'outside the limit',lease:'connection lost',not_armed:'not armed'}

export function cutStatusLabel(cut:CutRecord,active:boolean){
  if(cut.status==='finished') return 'Finished'
  if(cut.status==='running') return active?'Cutting now':'No result recorded'
  const percent=cut.lines?Math.min(100,Math.floor((cut.linesDone/cut.lines)*100)):0
  if(cut.status==='stopped') return `Stopped at ${percent}%`
  return `Failed at ${percent}%${cut.reason?` (${FAIL_REASONS[cut.reason]||cut.reason.replaceAll('_',' ')})`:''}`
}

export function cutDuration(cut:Pick<CutRecord,'startedAt'|'endedAt'>){
  if(!cut.endedAt) return '—'
  const seconds=Math.round((Date.parse(cut.endedAt)-Date.parse(cut.startedAt))/1000)
  if(!Number.isFinite(seconds)||seconds<0) return '—'
  const h=Math.floor(seconds/3600), m=Math.floor((seconds%3600)/60), s=seconds%60
  return h?`${h} h ${m} min`:m?`${m} min ${s} s`:`${s} s`
}

export const CUTS_PER_PAGE=10

/** One page of the history. A page past the end shows the last page. */
export function cutPage<T>(cuts:T[],page:number){
  const pages=Math.max(1,Math.ceil(cuts.length/CUTS_PER_PAGE))
  const current=Math.min(Math.max(1,page),pages)
  const start=(current-1)*CUTS_PER_PAGE
  const rows=cuts.slice(start,start+CUTS_PER_PAGE)
  return {rows,page:current,pages,first:rows.length?start+1:0,last:start+rows.length}
}
