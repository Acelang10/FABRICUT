"use client"
import {useCallback,useEffect,useState} from 'react'
import {api} from '@/lib/client/api'
import {cutDuration,cutStatusLabel} from '@/lib/cuts'
import type {CutRecord} from '@/lib/types'

const BADGE={running:'badge-in-progress',finished:'badge-completed',stopped:'badge-pending',failed:'badge-pending'} as const

/** Past cuts, newest first. `version` changes when a cut is saved; `activeId` is the cut running from this page. */
export default function CutHistory({version,activeId}:{version:number;activeId:string|null}){
  const [cuts,setCuts]=useState<CutRecord[]|null>(null)
  const [error,setError]=useState('')

  const load=useCallback(async()=>{
    try{ setCuts((await api<{cuts:CutRecord[]}>('/cuts')).cuts); setError('') }
    catch(e){ setError(e instanceof Error?e.message:'Cut history unavailable') }
  },[])
  useEffect(()=>{ void load() },[load,version])

  return <section className="card" aria-labelledby="cut-history-title">
    <div className="card-header" style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12}}>
      <h2 id="cut-history-title">Cut history</h2>
      <button className="btn btn-secondary" type="button" onClick={()=>void load()}>Refresh</button>
    </div>
    <div className="card-body">
      {error?<p role="alert">Cut history could not be loaded: {error}</p>:null}
      {!cuts&&!error?<p role="status">Loading cut history…</p>:null}
      {cuts&&!cuts.length?<p>No cuts yet. Each cut you start from this page is listed here.</p>:null}
      {cuts?.length?<div style={{overflowX:'auto'}}>
        <table className="table">
          <thead><tr><th>Started</th><th>Pattern</th><th>Size</th><th>Cut length</th><th>Speed</th><th>Time</th><th>Result</th></tr></thead>
          <tbody>{cuts.map(cut=>(
            <tr key={cut.id}>
              <td style={{whiteSpace:'nowrap'}}>{new Date(cut.startedAt).toLocaleString('en-PH',{dateStyle:'medium',timeStyle:'short'})}</td>
              <td style={{overflowWrap:'anywhere',minWidth:140}}>{cut.name}</td>
              <td style={{whiteSpace:'nowrap'}}>{cut.widthMm.toFixed(1)} × {cut.heightMm.toFixed(1)} mm</td>
              <td style={{whiteSpace:'nowrap'}}>{cut.lengthMm.toFixed(1)} mm</td>
              <td style={{whiteSpace:'nowrap'}}>{cut.feed} mm/min</td>
              <td style={{whiteSpace:'nowrap'}}>{cutDuration(cut)}</td>
              <td><span className={`badge ${BADGE[cut.status]}`}>{cutStatusLabel(cut,cut.id===activeId)}</span></td>
            </tr>
          ))}</tbody>
        </table>
      </div>:null}
    </div>
  </section>
}
