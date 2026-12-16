'use client'
import {useState} from 'react'
export default function CopyPost({label,text}:{label:string,text:string}){
 const [status,setStatus]=useState('')
 return <details className="rounded-xl border border-zinc-700 p-3">
   <summary className="cursor-pointer text-sm">{label} · текст публикации</summary>
   <pre className="whitespace-pre-wrap break-words text-xs text-zinc-300 my-3 font-sans">{text}</pre>
   <button className="px-3 py-2 rounded-full border border-amber-400/50 text-amber-300 text-xs" onClick={async()=>{try{await navigator.clipboard.writeText(text);setStatus('Скопировано')}catch{setStatus('Не удалось скопировать: выделите текст вручную')}}}>Копировать текст</button>
   <span role="status" className="ml-3 text-xs text-zinc-400">{status}</span>
 </details>
}
