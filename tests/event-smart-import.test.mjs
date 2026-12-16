import test from 'node:test'
import assert from 'node:assert/strict'
import { featuredSource, venueDate, parseVbSpaces, chaikaDetails } from '../src/lib/server/events/smartSources.ts'
import { registerHooks } from 'node:module'
registerHooks({resolve(specifier,context,nextResolve) {
  return nextResolve(specifier==='./eventEditorial' && context.parentURL?.endsWith('/src/lib/eventRelevance.ts') ? './eventEditorial.ts' : specifier,context)
}})
const { editorialRelevance } = await import('../src/lib/eventRelevance.ts')

test('only explicitly supported calendar URLs are featured',()=>{
  assert.equal(featuredSource('https://www.vbspaces.com/es/eventos/'),'vbspaces')
  assert.equal(featuredSource('https://chaika.org/events/'),'chaika')
  assert.equal(featuredSource('https://chaika.org.evil.test/events/'),null)
  assert.equal(featuredSource('http://chaika.org/events/'),null)
})
test('real calendar date format and invalid dates',()=>{
  assert.equal(venueDate('27 DE JANUARY DE 2027'),'2027-01-27')
  assert.equal(venueDate('9 DE ABRIL DE 2027'),'2027-04-09')
  assert.equal(venueDate('31 DE FEBRUARY DE 2027'),null)
})
test('venue extracts actual listing facts, not guessed time or language',()=>{
  const html=`<div id="e425" class="padlr"><strong>27 DE JANUARY DE 2027</strong><h2><a href="es/skryptonite-/">SKRYPTONITE</a></h2><div>Gira europea. Concierto en Alicante.</div><a href="https://chaika.org/event/skryptonite-alicante/">Comprar entradas</a></div>
  <div id="e450"><strong>16 DE FEBRUARY DE 2027</strong><h2><a href="es/artist/">Speaker</a></h2><div>Hora: 19:00. Idioma del evento: Ruso. Entradas: desde 40 €.</div><a href="https://example.test/tickets">Comprar entradas</a></div>
  <div id="e999"><strong>31 DE DECEMBER DE 2026</strong><h2><a href="es/party/">Party</a></h2><div>Fiesta.</div><a href="https://www.instagram.com/event/">Comprar entradas</a></div>
  <div id="e1000"><strong>31 DE FEBRUARY DE 2027</strong><h2><a href="es/invalid/">Invalid</a></h2></div>`
  const rows=parseVbSpaces(html)
  assert.equal(rows.length,3)
  assert.deepEqual([rows[0].title,rows[0].date,rows[0].time,rows[0].language],['SKRYPTONITE','2027-01-27',null,null])
  assert.equal(rows[0].pageUrl,'https://www.vbspaces.com/es/skryptonite-/')
  assert.equal(rows[1].language,'Русский')
  assert.equal(rows[1].time,'19:00')
  assert.equal(rows[1].price,40)
  assert.equal(rows[2].ticketUrl,null)
})
test('reject off-site detail links and keep uncertain times unknown',()=>{
  const rows=parseVbSpaces(`<div id="e1"><strong>18 DE MARCH DE 2027</strong><h2><a href="https://evil.test/event/">Fake</a></h2></div><div id="e2"><strong>18 DE MARCH DE 2027</strong><h2><a href="es/show/">Show</a></h2>Hora: 18:00. Hora: 19:00. Event postponed.</div>`)
  assert.equal(rows.length,1)
  assert.equal(rows[0].time,null)
  assert.equal(rows[0].status,'postponed')
})
test('CHAIKA selects only local first-party details, with bounded link count',()=>{
  const items=[
    {name:'Artist Alicante, VB Spaces',url:'https://chaika.org/event/artist-alicante/'},
    {name:'Artist Barcelona',url:'https://chaika.org/event/artist-barcelona/'},
    {name:'Fake Alicante',url:'https://chaika.org.evil.test/event/evil/'},
    {name:'Valencia',url:'https://chaika.org/event/artist-valencia/'}
  ]
  const html='<script type="application/ld+json">'+JSON.stringify({'@graph':[{'@type':'ItemList',itemListElement:items.map(item=>({'@type':'ListItem',item}))}]})+'</script>'
  assert.deepEqual(chaikaDetails(html),['https://chaika.org/event/artist-alicante/','https://chaika.org/event/artist-valencia/'])
  assert.deepEqual(chaikaDetails(html,1),['https://chaika.org/event/artist-alicante/'])
})
test('editorial score prioritizes local accessible events and explicit language',()=>{
  const show={title:'Ballet Queen & ABBA',city:'Torrevieja',province:'Alicante',category:'concerts',ticket_url:'https://example.test/ticket'}
  const exhibit={title:'Exposición',city:'Valencia',province:'Valencia',category:'exhibitions',starts_at:'2026-12-01',ends_at:'2027-04-01'}
  assert.ok(editorialRelevance(show).score>editorialRelevance(exhibit).score)
  assert.ok(editorialRelevance({...show,language:'Русский'}).score>editorialRelevance(show).score)
  assert.equal(editorialRelevance({...show,event_status:'cancelled'}).score,0)
  assert.equal(editorialRelevance({...show,city:'Madrid',province:'Madrid'}).score,0)
  assert.equal(editorialRelevance({...show,city:'Castellón de la Plana',province:'Valencia'}).score,0)
})


import { livesicAlicanteApi, parseLivesicAlicante } from '../src/lib/server/events/smartSources.ts'
test('only the existing Alicante city calendar switches to the licensed API',()=>{
  const url = new URL(livesicAlicanteApi('https://livesic.com/agenda.ics?municipio=Alicante',60,300,new Date('2026-12-17T00:00:00Z')))
  assert.equal(url.searchParams.get('municipio'),'Alicante/Alacant')
  assert.equal(url.searchParams.get('limite'),'100')
  assert.equal(url.searchParams.get('hasta'),'2027-02-15')
  assert.equal(livesicAlicanteApi('https://livesic.com/agenda.ics?municipio=Torrevieja',60,100),null)
  assert.equal(livesicAlicanteApi('https://livesic.com.evil.test/agenda.ics?municipio=Alicante',60,100),null)
})
test('Livesic API accepts licensed local facts without treating empty prices or missing organizer as known',()=>{
  const base={ id:27160,titulo:'Christmas concert',fecha_inicio:'2026-12-17T20:00:00+01:00',fecha_fin:null,gratis:false,precio:'25.00',moneda:'EUR',url:'https://livesic.com/evento/christmas-concert',entradas_url:'https://example.test/tickets',imagen_url:'https://example.test/poster.jpg',sala:{municipio:'Alicante/Alacant',provincia:'Alacant/Alicante',nombre:'Teatro Principal'},promotora:null }
  const rows=parseLivesicAlicante(JSON.stringify({datos:[base,{...base,id:27181,precio:''},{...base,id:5,sala:{municipio:'Madrid'}},{...base,id:6,url:'https://evil.test/evento/wrong'}],licencia:{nombre:'Creative Commons Reconocimiento 4.0 Internacional (CC BY 4.0)'}}))
  assert.equal(rows.length,2)
  assert.equal(rows[0].start,'2026-12-17T19:00:00.000Z')
  assert.equal(rows[0].price,25)
  assert.equal(rows[0].organizer,null)
  assert.equal(rows[1].price,null)
  assert.equal('imageUrl' in rows[0],false)
  assert.throws(()=>parseLivesicAlicante(JSON.stringify({datos:[base]})),/лицензия|лицензи/)
})
