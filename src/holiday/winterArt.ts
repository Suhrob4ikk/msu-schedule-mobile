/**
 * Рисунки зимней мастерской — копия frontend/src/components/holiday/winterArt.ts сайта (7 дек 2026) для SvgXml:
 * без CSS-классов и «currentColor» (react-native-svg их не знает), у грузовика нет летящих снежков.
 */
export const winterFigures=[
  {id:'classic',name:'Классик',hat:'bucket',hatColor:'#8d9eab',scarf:'#c34b46',nose:'carrot',arms:'open'},
  {id:'polar',name:'Полярник',hat:'hood',hatColor:'#344d85',scarf:'#588fd1',stripe:'#e7f3ff',nose:'stub',arms:'raised'},
  {id:'pom',name:'Помпон',hat:'pom',hatColor:'#267361',scarf:'#e28349',stripe:'#ffdb98',nose:'carrot',arms:'bent'},
  {id:'frost',name:'Морозец',hat:'cap',hatColor:'#365774',scarf:'#6d5498',nose:'button',arms:'open'},
  {id:'ears',name:'Наушники',hat:'ears',hatColor:'#864866',scarf:'#327f76',stripe:'#b3e2d8',nose:'stub',arms:'bent'},
  {id:'striped',name:'Полосатик',hat:'cap',hatColor:'#a65528',scarf:'#516694',stripe:'#f9d078',nose:'button',arms:'raised'}
 ] as const;
const snowHats={
  cap:'<path d="M14 14q0-7 8-7t8 7z" fill="currentColor"/><path d="M13 14h18" stroke="currentColor" stroke-width="2.7" stroke-linecap="round"/>',
  hood:'<path d="M11 16q0-11 11-11 10 0 11 11l-4 6-3-8h-8l-3 8z" fill="currentColor"/><path d="M14 15q8-5 16 0" stroke="#d8e8f4" stroke-width="1.6" fill="none"/>',
  pom:'<path d="M14 15q1-9 8-9t8 9z" fill="currentColor"/><circle cx="22" cy="5.5" r="3" fill="currentColor"/><path d="M13 15h18m-12-6v3m5-3 1 3" stroke="#d8e8f4" stroke-width="1.35" stroke-linecap="round"/>',
  bucket:'<path d="m14 15 2-9 12-1 3 10z" fill="currentColor" stroke="#435864" stroke-width="1"/><path d="m15 9 14-1m-16 7h20" stroke="#d9e4ed" stroke-width="1.3" stroke-linecap="round"/>',
  ears:'<path d="M13 18q0-12 9-12t9 12" fill="none" stroke="currentColor" stroke-width="2.3"/><path d="M13 15v6m18-6v6" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/>'
};
const snowNoses={
  carrot:'<path d="m22 22 8 2-8 1.9z" fill="#e7842d"/>',
  stub:'<path d="m22 22 5.7 1.5-5.7 1.8z" fill="#e78248"/>',
  button:'<circle cx="23" cy="23.8" r="2.1" fill="#c86c57"/>'
};
const snowArms={
  open:'M13 37 5 30m26 7 7-9',
  raised:'M13 36l-6-10m1 2-4-1m27 9 7-10m-1 2 4-2',
  bent:'M13 36l-6-2-4 3m5-3-2-3m25 5 5 1 4-4'
};
export type FigureId = typeof winterFigures[number]["id"];
export function winterFigure(id: FigureId, key: string, stage = 3){
  const style=winterFigures.find(figure=>figure.id===id)!;
  const ice='figure-ice-'+key;
  const stripe="stripe" in style?'<path d="m19 28 .3 2m5-1 .3 2m3.3.5 2.5-.5m-1 3.2 2.5-.5" stroke="'+style.stripe+'" stroke-width="1.3" stroke-linecap="round"/>':'';
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 59" aria-hidden="true"><defs><radialGradient id="'+ice+'" cx=".34" cy=".24" r=".75"><stop stop-color="#fff"/><stop offset=".64" stop-color="#e8f4ff"/><stop offset="1" stop-color="#9dbbd6"/></radialGradient></defs>'+
    '<ellipse cx="22" cy="54" rx="17" ry="3" fill="#68879f" opacity=".32"/><ellipse opacity="'+(stage>0?1:0)+'" cx="22" cy="45" rx="16" ry="11" fill="url(#'+ice+')"/>'+
    '<g opacity="'+(stage>1?1:0)+'"><path d="'+snowArms[style.arms]+'" stroke="#76523d" stroke-width="1.7" fill="none" stroke-linecap="round"/><circle cx="22" cy="33" r="11" fill="url(#'+ice+')"/><path d="M22 33v4" stroke="#34465a" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="0 4"/></g>'+
    '<g opacity="'+(stage>2?1:0)+'"><circle cx="22" cy="20" r="9.5" fill="url(#'+ice+')"/>'+snowHats[style.hat].replace(/currentColor/g, style.hatColor)+'<path d="M15 27q7 4 14 0l1 9" stroke="'+style.scarf+'" fill="none" stroke-width="3.3" stroke-linecap="round"/>'+stripe+
    '<path d="M19 20h.1m6 0h.1" stroke="#273747" stroke-width="2.3" stroke-linecap="round"/>'+snowNoses[style.nose]+'</g></svg>';
}
export const WINTER_TRUCK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 63" aria-hidden="true">
  <defs>
    <linearGradient id="cab" x1="0" y1="0" x2=".15" y2="1"><stop stop-color="#ffe499"/><stop offset=".43" stop-color="#f9aa39"/><stop offset="1" stop-color="#a8521c"/></linearGradient>
    <linearGradient id="glass" x1="0" y1="0" x2=".6" y2="1"><stop stop-color="#acd5dc"/><stop offset=".53" stop-color="#426975"/><stop offset="1" stop-color="#18323f"/></linearGradient>
    <linearGradient id="metal" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#d5e0e4"/><stop offset=".46" stop-color="#8fa2a9"/><stop offset="1" stop-color="#435966"/></linearGradient>
    <linearGradient id="cargo" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff"/><stop offset=".62" stop-color="#e4f2fb"/><stop offset="1" stop-color="#91b4cd"/></linearGradient>
  </defs>
  <ellipse cx="81" cy="58" rx="70" ry="3.4" fill="#142631" opacity=".38"/>
  <path d="M12 43h111l6 8H13z" fill="#263540" stroke="#18242f"/>
  <path d="M16 25h60l-3 18H20z" fill="#70512f" stroke="#573919"/>
  <path d="M19 30q4-12 11-10 6-8 13-6 5-6 12 1 9-3 17 10l4 9H19z" fill="url(#cargo)"/>
  <path d="M15 27h63l-6 17H19z" fill="url(#cab)" stroke="#a15929" stroke-width="1.1"/>
  <path d="M19 29h55m-54 12h51M25 31l1 8m10-8 1 8m11-8 1 8m11-8 1 8" stroke="#fbe6ad" stroke-opacity=".62"/>
  <path d="M78 43V26l8-12h23l10 16 10 6v12H77z" fill="url(#cab)" stroke="#934c24"/>
  <path d="M88 17h19l8 14H83z" fill="url(#glass)" stroke="#364e56"/>
  <path d="M87 18h18l-21 7z" fill="#d5f0f2" opacity=".42"/>
  <path d="M101 18v12m-20 4h16m-10 9h12" fill="none" stroke="#53656c" stroke-width="1"/>
  <rect x="94" y="9.5" width="8" height="4" rx="1.4" fill="#ffe491"/>
  <rect x="121" y="35" width="6" height="3.2" rx="1.1" fill="#fff5b6"/>
  <g fill="#20313a" stroke="#4c606b" stroke-width="1.5">
    <circle cx="29" cy="51" r="9.1"/><circle cx="51" cy="51" r="9.1"/><circle cx="109" cy="51" r="9.1"/>
  </g>
  <g fill="#9db4c1" stroke="#405664" stroke-width="1.5">
    <circle cx="29" cy="51" r="4"/><circle cx="51" cy="51" r="4"/><circle cx="109" cy="51" r="4"/>
  </g>
  <path d="M139 44 99 6H66" fill="none" stroke="#23343d" stroke-linecap="round" stroke-width="7"/>
  <path d="M139 44 99 6H66" fill="none" stroke="url(#metal)" stroke-linecap="round" stroke-width="4.3"/>
  <path d="m101 11 13 32m7-21 8 19" fill="none" stroke="#7e9199" stroke-width="1.7"/>
  <path d="M127 43l12-8h9l3 16 8 3v4h-22l-10-7z" fill="url(#cab)" stroke="#794826" stroke-width="1.2"/>
  <path d="M135 46l8-7h5l5 13 6 3-3 2h-17z" fill="#243841" stroke="#bc8b4c" stroke-width="1.3"/>
  <g stroke="#c8dae5" stroke-width="1.4" fill="none">
    <circle cx="145" cy="50" r="5"/><path d="m141 47 8 6m0-6-8 6"/>
  </g>
  <path d="M140 56q4-4 9-3 3-3 5 1l5 2v2h-19z" fill="url(#cargo)"/>
</svg>`;

export const WINTER_DRIFT = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 31" preserveAspectRatio="none"><defs><linearGradient id="drift" x2="0" y2="1"><stop stop-color="#fff"/><stop offset=".42" stop-color="#e9f3fc"/><stop offset="1" stop-color="#9cb6d0"/></linearGradient></defs><path d="M0 23Q9 20 17 22Q28 22 43 14Q55 8 69 13Q84 17 101 14Q118 8 130 12Q149 21 167 20Q186 19 204 12Q227 5 242 11Q262 14 270 10Q295 4 311 10Q331 20 354 15Q377 9 388 13Q402 19 420 15V31H0Z" fill="url(#drift)"/><path d="M0 28Q44 17 67 24T141 21T212 22T282 17T354 23T420 20V31H0Z" fill="#c4d8eb" opacity=".58"/><path d="M13 24Q34 21 51 14m105 10q21-1 41-8m72-1q25-8 39-3m46 6q21-4 30-3" fill="none" stroke="#fff" stroke-linecap="round" opacity=".77"/></svg>';

/** Снегоуборщик по слоям — чтобы снег в кузове рос по мере уборки (владелец 8 дек 2026): задняя часть, снег, передняя. */
const truckDefs = WINTER_TRUCK.slice(0, WINTER_TRUCK.indexOf('</defs>') + 7);
const cargoAt = WINTER_TRUCK.indexOf('<path d="M19 30q4-12');
const cargoEnd = WINTER_TRUCK.indexOf('/>', cargoAt) + 2;
export const TRUCK_BACK = WINTER_TRUCK.slice(0, cargoAt) + '</svg>';
export const TRUCK_CARGO = truckDefs + WINTER_TRUCK.slice(cargoAt, cargoEnd) + '</svg>';
export const TRUCK_FRONT = truckDefs + WINTER_TRUCK.slice(cargoEnd);
